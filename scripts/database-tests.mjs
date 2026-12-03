// SPDX-License-Identifier: Apache-2.0

// Which of a package's tests need a database: those that start one, themselves or through their
// helpers, found from their code so no list goes out of date.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const startsDatabase = /\bstartTestDatabase\b/u;
const importing = /\bfrom\s+"([^"]+)"/gu;

// Whether a test or helper starts one, through helpers alone, as the code under test never does.
function reachesDatabase(path, known) {
  const found = known.get(path);
  if (found !== undefined) return found;
  // A helper being read answers false to itself, so helpers importing each other end.
  known.set(path, false);
  const text = readFileSync(path, "utf8");
  const sources = [...text.matchAll(importing)].map(([, source]) => source);
  const reaches =
    startsDatabase.test(text) ||
    sources
      .filter(
        (source) =>
          source.startsWith(".") && basename(source).startsWith("test-"),
      )
      .map((source) => join(dirname(path), source))
      .some((helper) => existsSync(helper) && reachesDatabase(helper, known));
  known.set(path, reaches);
  return reaches;
}

// A package folder's tests that need a database, by their paths in it.
export function databaseTests(folder, root = process.cwd()) {
  const source = join(root, folder, "src");
  const known = new Map();
  return readdirSync(source, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.test\.tsx?$/u.test(file))
    .filter((file) => reachesDatabase(join(source, file), known))
    .map((file) => `src/${file}`)
    .sort();
}
