// SPDX-License-Identifier: Apache-2.0

// The file-space command, for whoever runs Fathom: what uses the room for files, in amounts only.

import { columnTablePolicies, columnTables, inMegabytes } from "@fathom/shared";
import { pathToFileURL } from "node:url";
import { loadFileStorageBytes } from "./config.ts";
import { runDatabaseCommand } from "./database-command.ts";
import { type FileSpace, readFileSpace } from "./data/file-space.ts";

const tableName = (table: string | null): string => {
  if (table === "private") return "Private pages";
  const known = columnTables.find((each) => each === table);
  if (known === undefined) return "Columns removed or drafted";
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  return columnTablePolicies[known].name;
};

export function fileSpaceLines(
  { usedBytes, byTable, byPerson }: FileSpace,
  storageBytes: number,
): string[] {
  return [
    `Files use ${inMegabytes(usedBytes)} of ${inMegabytes(storageBytes)}, leaving ${inMegabytes(Math.max(storageBytes - usedBytes, 0))}.`,
    "",
    "By table:",
    ...byTable.map(
      ({ table, bytes }) => `  ${tableName(table)}: ${inMegabytes(bytes)}`,
    ),
    "",
    "By person, leaving out private pages:",
    ...byPerson.map(({ name, bytes }) => `  ${name}: ${inMegabytes(bytes)}`),
  ];
}

export function fileSpaceCommand(
  environment: NodeJS.ProcessEnv = process.env,
): Promise<number> {
  return runDatabaseCommand(environment, async (database) => {
    const lines = fileSpaceLines(
      await readFileSpace(database),
      loadFileStorageBytes(environment),
    );
    console.log(lines.join("\n"));
  });
}

/* v8 ignore start -- Only runs as a separate process; the tests call fileSpaceCommand. */
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = await fileSpaceCommand();
}
/* v8 ignore stop */
