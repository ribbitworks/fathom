// SPDX-License-Identifier: Apache-2.0

// Tests of how scripts/lib.sh tells whether the Node.js on the path has its own pnpm, with fictional
// node and pnpm programs in throwaway folders.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const lib = fileURLToPath(new URL("lib.sh", import.meta.url));
const wanted = "10.0.0";
const folders = [];

// A folder of programs, each printing the version given.
function programs(versions) {
  const folder = mkdtempSync(join(tmpdir(), "fathom-node-pnpm-"));
  folders.push(folder);
  for (const [name, version] of Object.entries(versions)) {
    const program = join(folder, name);
    writeFileSync(program, `#!/bin/sh\necho ${version}\n`);
    chmodSync(program, 0o755);
  }
  return folder;
}

// Whether lib.sh finds pnpm of the wanted version beside the first node on the path.
function hasPnpm(...path) {
  const result = spawnSync(
    "bash",
    ["-c", `source "${lib}"; node_has_pnpm ${wanted}`],
    {
      encoding: "utf8",
      env: { PATH: [...path, "/usr/bin", "/bin"].join(":") },
    },
  );
  return result.status === 0;
}

afterEach(() => {
  for (const folder of folders.splice(0))
    rmSync(folder, { recursive: true, force: true });
});

describe("the Node.js on the path's own pnpm", () => {
  it("is found beside that Node.js", () => {
    assert.equal(hasPnpm(programs({ node: "v24.0.0", pnpm: wanted })), true);
  });

  it("is missing when only another Node.js's pnpm is on the path", () => {
    const other = programs({ pnpm: wanted });
    assert.equal(hasPnpm(programs({ node: "v24.0.0" }), other), false);
  });

  it("is missing when it is another version", () => {
    assert.equal(hasPnpm(programs({ node: "v24.0.0", pnpm: "9.0.0" })), false);
  });
});
