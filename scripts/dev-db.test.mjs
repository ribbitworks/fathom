// SPDX-License-Identifier: Apache-2.0

// Tests of starting the development database and restoring its fictional data. Each test runs the
// script from a copy in a throwaway folder, with stand-ins for the container runtime, pnpm and the
// seed program, so no database is needed.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const scripts = fileURLToPath(new URL(".", import.meta.url));
const developmentSecrets = [
  "postgres_superuser_password",
  "fathom_migrator_password",
  "fathom_app_password",
  "fathom_auth_secret",
  "dev_account_password",
];
const folders = [];

function tool(tools, name, body) {
  writeFileSync(join(tools, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
}

// A copy of the script whose seed program records each step it is asked for, and fails at the step
// named, if any.
function copy(failingStep = "") {
  const root = mkdtempSync(join(tmpdir(), "fathom-dev-db-"));
  folders.push(root);
  mkdirSync(join(root, "scripts"));
  for (const name of ["lib.sh", "dev-db.sh"])
    copyFileSync(join(scripts, name), join(root, "scripts", name));
  mkdirSync(join(root, ".dev", "secrets"), { recursive: true });
  for (const name of developmentSecrets)
    writeFileSync(join(root, ".dev", "secrets", name), "fictional-secret\n");
  const tools = join(root, "tools");
  mkdirSync(tools);
  tool(tools, "docker", "exit 0");
  tool(tools, "pnpm", "exit 0");
  const steps = join(root, "steps");
  tool(tools, "node", `echo "$2" >>"${steps}"\n[ "$2" != "${failingStep}" ]`);
  return { root, tools, steps };
}

function reseed({ root, tools }, environment = {}) {
  return spawnSync("bash", ["scripts/dev-db.sh", "reseed"], {
    cwd: root,
    encoding: "utf8",
    env: {
      PATH: `${tools}:${process.env.PATH ?? ""}`,
      HOME: process.env.HOME,
      ...environment,
    },
  });
}

afterEach(() => {
  for (const made of folders.splice(0))
    rmSync(made, { recursive: true, force: true });
});

describe("scripts/dev-db.sh reseed", () => {
  it("removes the fictional data, then adds it again and ends with the password", () => {
    const repository = copy();
    const result = reseed(repository);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(repository.steps, "utf8"), "unseed\nseed\n");
    assert.match(
      result.stdout.trimEnd().split("\n").at(-1),
      /with the password fictional-secret$/,
    );
  });

  it("names where the password is kept, without printing it, when asked to hide it", () => {
    const repository = copy();
    const result = reseed(repository, { FATHOM_DEV_SHOW_PASSWORD: "false" });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(!result.stdout.includes("fictional-secret"), result.stdout);
    assert.ok(!result.stderr.includes("fictional-secret"), result.stderr);
    assert.match(
      result.stdout.trimEnd().split("\n").at(-1),
      /their password is in \.dev\/secrets\/dev_account_password$/,
    );
  });

  it("adds nothing when removing fails", () => {
    const repository = copy("unseed");
    const result = reseed(repository);
    assert.notEqual(result.status, 0);
    assert.equal(readFileSync(repository.steps, "utf8"), "unseed\n");
  });

  it("fails when adding the data again fails", () => {
    const repository = copy("seed");
    const result = reseed(repository);
    assert.notEqual(result.status, 0);
    assert.equal(readFileSync(repository.steps, "utf8"), "unseed\nseed\n");
  });

  it("asks for the setup command and runs nothing without the secrets", () => {
    const repository = copy();
    rmSync(join(repository.root, ".dev"), { recursive: true });
    const result = reseed(repository);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /run 'pnpm dev:setup' first/);
    assert.ok(!existsSync(repository.steps));
  });
});

describe("scripts/dev-db.sh up", () => {
  const start = ({ root, tools }) =>
    spawnSync("bash", ["scripts/dev-db.sh", "up"], {
      cwd: root,
      encoding: "utf8",
      env: {
        PATH: `${tools}:${process.env.PATH ?? ""}`,
        HOME: process.env.HOME,
      },
    });
  // A container runtime whose database doesn't start, or whose step named fails, logging what is given.
  const failingDatabase = (logged, failing = "up") => {
    const repository = copy();
    tool(
      repository.tools,
      "docker",
      `case " $* " in *" ${failing} "*) exit 1 ;; *" logs "*) echo "${logged}" ;; esac`,
    );
    return repository;
  };

  it("says to reset a database made with another PostgreSQL version", () => {
    const result = start(
      failingDatabase(
        "Counter to that, there appears to be PostgreSQL data in:",
      ),
    );
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /run 'pnpm dev:reset'/);
  });

  it("says nothing of resetting when the database doesn't start for another reason", () => {
    const result = start(failingDatabase("no space left on device"));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /The development database did not start/);
    assert.doesNotMatch(result.stderr, /dev:reset/);
  });

  it("says nothing of resetting when the image doesn't build, whatever an earlier database logged", () => {
    const result = start(
      failingDatabase("there appears to be PostgreSQL data in:", "build"),
    );
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stderr, /dev:reset/);
  });
});
