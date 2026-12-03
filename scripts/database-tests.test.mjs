// SPDX-License-Identifier: Apache-2.0

// Tests of scripts/database-tests.mjs: telling a package's tests that need a database from its unit
// tests, by what starts one.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { databaseTests } from "./database-tests.mjs";

describe("a package's tests that need a database", () => {
  it("are those starting one, themselves or through their helpers", () => {
    const root = mkdtempSync(join(tmpdir(), "fathom-database-tests-"));
    const importing = (...sources) =>
      sources.map((source) => `import { x } from "${source}";\n`).join("");
    const starting =
      'import { startTestDatabase } from "@fathom/test-utils";\n';
    const files = {
      "people.test.ts": starting,
      "lists.test.ts": importing("./test-lists.ts"),
      "data/rules.test.ts": importing("./rules.ts", "@fathom/test-utils"),
      "data/teams.test.ts": importing("../test-lists.ts"),
      "data/rules.ts": starting,
      "test-lists.ts": importing("./test-app.ts", "./test-missing.ts"),
      "test-app.ts": `${starting}${importing("./test-lists.ts")}`,
    };
    try {
      mkdirSync(join(root, "app", "src", "data"), { recursive: true });
      for (const [file, text] of Object.entries(files))
        writeFileSync(join(root, "app", "src", file), text);

      assert.deepEqual(databaseTests("app", root), [
        "src/data/teams.test.ts",
        "src/lists.test.ts",
        "src/people.test.ts",
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
