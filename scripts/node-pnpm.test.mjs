// SPDX-License-Identifier: Apache-2.0

// Tests of how scripts/lib.sh tells whether the Node.js on the path has its own pnpm, and installs
// it, with fictional npm and pnpm programs in throwaway folders.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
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

function executable(path, contents) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
  chmodSync(path, 0o755);
}

function program(path, output) {
  executable(path, `#!/bin/sh\necho ${output}\n`);
}

// As pnpm's package holds it before its install script runs: a script with no line naming its
// interpreter, which only a shell can run.
function standIn(path, output) {
  executable(path, `echo ${output}\n`);
}

// A Node.js whose npm installs global packages under a prefix apart from its own folder, as a
// custom npm prefix does, with pnpm there when a version is given.
function nodeWith(pnpm, write = program) {
  const own = folder();
  const prefix = folder();
  symlinkSync(process.execPath, join(own, "node"));
  program(join(own, "npm"), prefix);
  if (pnpm) write(join(prefix, "bin", "pnpm"), pnpm);
  return own;
}

// A Node.js whose npm installs pnpm as the stand-in, with the install script that replaces it, and
// fails when it isn't told to leave install scripts out.
function nodeInstallingPnpm(installScript) {
  const own = folder();
  const prefix = folder();
  const packaged = join(prefix, "lib", "node_modules", "pnpm");
  const pnpm = join(prefix, "bin", "pnpm");
  symlinkSync(process.execPath, join(own, "node"));
  executable(
    join(own, "npm"),
    `#!/bin/sh
case "$1" in
  prefix) echo "${prefix}" ;;
  root) echo "${prefix}/lib/node_modules" ;;
  install)
    case " $* " in *" --ignore-scripts "*) ;; *) exit 1 ;; esac
    mkdir -p "${packaged}" "${prefix}/bin"
    echo 'echo ${wanted}' >"${pnpm}"
    chmod +x "${pnpm}"
    cp "${own}/install.js" "${packaged}/install.js"
    ;;
esac
`,
  );
  writeFileSync(join(own, "install.js"), installScript(pnpm));
  return own;
}

const puttingProgramInPlace = (pnpm) =>
  `require("node:fs").writeFileSync(${JSON.stringify(pnpm)}, "#!/bin/sh\\necho ${wanted}\\n");`;

function pnpmAlone() {
  const own = folder();
  program(join(own, "pnpm"), wanted);
  return own;
}

function succeeds(command, ...path) {
  const result = spawnSync("bash", ["-c", `source "${lib}"; ${command}`], {
    encoding: "utf8",
    env: { PATH: [...path, "/usr/bin", "/bin"].join(":") },
  });
  return result.status === 0;
}

function hasPnpm(...path) {
  return succeeds(`node_has_pnpm ${wanted}`, ...path);
}

function installsPnpm(...path) {
  return succeeds(`install_node_pnpm ${wanted}`, ...path);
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

  it("is missing when only a shell can start it", () => {
    assert.equal(hasPnpm(nodeWith(wanted, standIn)), false);
  });
});

describe("installing pnpm for the Node.js on the path", () => {
  it("puts pnpm's own program in place, without running other install scripts", () => {
    const node = nodeInstallingPnpm(puttingProgramInPlace);
    assert.equal(installsPnpm(node), true);
    assert.equal(hasPnpm(node), true);
  });

  it("fails when npm can't install it, though an older one is there", () => {
    const node = nodeInstallingPnpm(puttingProgramInPlace);
    assert.equal(installsPnpm(node), true);
    const npm = join(node, "npm");
    writeFileSync(
      npm,
      readFileSync(npm, "utf8").replace("install)", "install) exit 1"),
    );
    assert.equal(installsPnpm(node), false);
  });

  it("fails when pnpm's program can't be put in place", () => {
    assert.equal(
      installsPnpm(nodeInstallingPnpm(() => "process.exit(1);")),
      false,
    );
  });
});
