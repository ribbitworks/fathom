// SPDX-License-Identifier: Apache-2.0

// Tests of how scripts/lib.sh tells whether the Node.js on the path has its own pnpm, with fictional
// node and pnpm programs in throwaway folders.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const lib = fileURLToPath(new URL("lib.sh", import.meta.url));
const wanted = "10.0.0";
const folders = [];

function folder() {
  const made = mkdtempSync(join(tmpdir(), "fathom-node-pnpm-"));
  folders.push(made);
  return made;
}

function program(path, output) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `#!/bin/sh\necho ${output}\n`);
  chmodSync(path, 0o755);
}

// A Node.js whose npm installs global packages under a prefix apart from its own folder, as a
// custom npm prefix does, with pnpm there when a version is given.
function nodeWith(pnpm) {
  const own = folder();
  const prefix = folder();
  program(join(own, "node"), "v24.0.0");
  program(join(own, "npm"), prefix);
  if (pnpm) program(join(prefix, "bin", "pnpm"), pnpm);
  return own;
}

function pnpmAlone() {
  const own = folder();
  program(join(own, "pnpm"), wanted);
  return own;
}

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
  for (const made of folders.splice(0))
    rmSync(made, { recursive: true, force: true });
});

describe("the Node.js on the path's own pnpm", () => {
  it("is found where its npm installs global packages", () => {
    assert.equal(hasPnpm(nodeWith(wanted)), true);
  });

  it("is missing when only another Node.js's pnpm is on the path", () => {
    assert.equal(hasPnpm(nodeWith(), pnpmAlone()), false);
  });

  it("is missing when it is another version", () => {
    assert.equal(hasPnpm(nodeWith("9.0.0")), false);
  });

  it("is missing when no Node.js is on the path", () => {
    assert.equal(hasPnpm(pnpmAlone()), false);
  });
});
