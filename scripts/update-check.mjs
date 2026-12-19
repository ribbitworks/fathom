// SPDX-License-Identifier: Apache-2.0

// What the update test finds wrong after updating an installation of the previous release: a table
// that lost rows, and, when the next release is a patch, anything in the database that changed.

// The query listing every table outside PostgreSQL's own schemas, a line each, as
// "<schema>.<table>|<rows>|<digest of its rows>", for psql's unaligned output. Rows are ordered byte
// by byte, since the two releases' database images may sort text by different versions of ICU.
export const tablesQuery = `SELECT format('%s.%s|%s|%s', schemaname, tablename,
    (xpath('/row/n/text()', counted))[1]::text,
    coalesce((xpath('/row/d/text()', counted))[1]::text, ''))
  FROM pg_tables,
    LATERAL query_to_xml(format(
      'SELECT count(*) AS n, md5(string_agg(t::text, E''\\n'' ORDER BY t::text COLLATE "C")) AS d FROM %I.%I AS t',
      schemaname, tablename), false, true, '') AS counted
  WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
  ORDER BY schemaname, tablename`;

// Each table's rows and digest, from tablesQuery's lines.
export function parseTables(output) {
  const tables = new Map();
  for (const line of output.split("\n")) {
    if (line.trim() === "") continue;
    const [table, rows, digest] = line.split("|");
    tables.set(table, { rows: Number(rows), digest });
  }
  return tables;
}

// A schema's dump from pg_dump, without its comments, which name the versions and times that made
// it, its blank lines, and the \restrict lines, which hold a random key each time.
export function comparableSchema(dump) {
  return dump
    .split("\n")
    .filter(
      (line) =>
        line.trim() !== "" &&
        !line.startsWith("--") &&
        !/^\\(?:un)?restrict\b/u.test(line),
    )
    .join("\n");
}

function firstDifference(before, after) {
  const beforeLines = before.split("\n");
  const afterLines = after.split("\n");
  const index = beforeLines.findIndex((line, at) => line !== afterLines.at(at));
  const at = index === -1 ? beforeLines.length : index;
  return `line ${String(at + 1)} was "${beforeLines.at(at) ?? ""}", now "${afterLines.at(at) ?? ""}"`;
}

// What the update did wrong, comparing the database before it with the database after it, each as
// { schema, tables }; nothing when it kept every row, and changed nothing when it had to.
export function updateProblems(before, after, { patch }) {
  const problems = [];
  for (const [table, { rows }] of before.tables) {
    const kept = after.tables.get(table);
    if (kept === undefined) problems.push(`${table} is gone`);
    else if (kept.rows < rows)
      problems.push(
        `${table} lost ${String(rows - kept.rows)} of its ${String(rows)} rows`,
      );
  }
  if (!patch) return problems;
  if (before.schema !== after.schema)
    problems.push(
      `The schema changed: ${firstDifference(before.schema, after.schema)}`,
    );
  for (const [table, { digest }] of after.tables) {
    const was = before.tables.get(table);
    if (was === undefined) problems.push(`${table} was added`);
    else if (was.digest !== digest) problems.push(`${table}'s rows changed`);
  }
  return problems;
}
