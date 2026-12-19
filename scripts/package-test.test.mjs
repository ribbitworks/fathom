// SPDX-License-Identifier: Apache-2.0

// Tests of scripts/package-test.mjs: a package's whole run waiting for a check's turn with its share
// of the cores, a run naming files going ahead on a few workers, runs within a turn as asked, and the
// script run as a package's test script.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { checkRuns } from "./check-turn.mjs";
import { namesFiles, runPackageTest } from "./package-test.mjs";

let folder;
let reports;
let runs;

function options(environment = {}) {
  return {
    folder: "apps/server",
    cores: 18,
    environment,
    slots: {
      ...checkRuns,
      atOnce: 1,
      folder,
      retryMilliseconds: 5,
      report: (message) => reports.push(message),
    },
    run: (args, given) => {
      runs.push({ args, ...given });
      return 0;
    },
  };
}

const workers = () => runs.map(({ VITEST_MAX_WORKERS }) => VITEST_MAX_WORKERS);

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "fathom-package-test-"));
  reports = [];
  runs = [];
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe("a package's test run", () => {
  it("waits for a check's turn for the whole package, with its share of a turn's cores", async () => {
    // Given another copy holding the turn
    writeFileSync(join(folder, "slot-0"), `${String(process.pid)}:held`);

    // When the whole package's tests are asked for
    const running = runPackageTest(["run", "--coverage"], options());
    while (reports.length === 0) await delay(5);

    // Then they wait, then run in the turn on the package's share
    assert.deepEqual(runs, []);
    rmSync(join(folder, "slot-0"));
    assert.equal(await running, 0);
    assert.deepEqual(workers(), ["8"]);
    assert.equal(runs[0]?.FATHOM_CHECK_SLOT, "1");
    assert.deepEqual(runs[0]?.args, ["run", "--coverage"]);
  });

  it("goes ahead at once on two workers when it names test files", async () => {
    writeFileSync(join(folder, "slot-0"), `${String(process.pid)}:held`);

    await runPackageTest(
      ["run", "src/config.test.ts", "--coverage.enabled=false"],
      options(),
    );

    assert.deepEqual(reports, []);
    assert.deepEqual(workers(), ["2"]);
    assert.equal(runs[0]?.FATHOM_CHECK_SLOT, undefined);
    assert.deepEqual(runs[0]?.args, [
      "run",
      "src/config.test.ts",
      "--coverage.enabled=false",
    ]);
  });

  it("takes a turn when only a folder or a part of a name is given", async () => {
    await runPackageTest(["run", "src/data/"], options());
    await runPackageTest(["run", "config"], options());

    assert.deepEqual(workers(), ["8", "8"]);
  });

  it("keeps the workers asked for", async () => {
    await runPackageTest(
      ["run", "src/config.test.ts"],
      options({ VITEST_MAX_WORKERS: "1" }),
    );

    assert.deepEqual(workers(), ["1"]);
  });

  it("runs as asked within a check's turn, waiting for nothing", async () => {
    writeFileSync(join(folder, "slot-0"), `${String(process.pid)}:held`);

    await runPackageTest(
      ["run", "--coverage"],
      options({ FATHOM_CHECK_SLOT: "1", VITEST_MAX_WORKERS: "4" }),
    );
    await runPackageTest(
      ["run", "src/config.test.ts"],
      options({ FATHOM_CHECK_SLOT: "1" }),
    );

    assert.deepEqual(reports, []);
    assert.deepEqual(workers(), ["4", undefined]);
  });
});

describe("whether a run names test files", () => {
  it("is told by a test file's name, not by folders, options or their values", () => {
    assert.equal(namesFiles(["run", "src/config.test.ts"]), true);
    assert.equal(namesFiles(["run", "config.test.tsx"]), true);
    assert.equal(namesFiles(["run", "--coverage.enabled=false"]), false);
    assert.equal(namesFiles(["run", "-t", "refuses an address"]), false);
    assert.equal(namesFiles(["run", "--shard", "1/3"]), false);
    assert.equal(namesFiles(["run", "--outputFile", "out/report.json"]), false);
    assert.equal(namesFiles(["run", "--project=a/b.test.ts"]), false);
  });
});

describe("the package test script", () => {
  const script = fileURLToPath(new URL("package-test.mjs", import.meta.url));

  // Runs the script with a fictional vitest first on the path, which prints what it was given.
  function runScript(args, environment = {}) {
    writeFileSync(
      join(folder, "vitest"),
      '#!/bin/sh\necho "$* with $VITEST_MAX_WORKERS"\nexit 3\n',
    );
    chmodSync(join(folder, "vitest"), 0o755);
    return spawnSync(process.execPath, [script, ...args], {
      encoding: "utf8",
      env: { PATH: `${folder}:${process.env.PATH}`, ...environment },
    });
  }

  it("runs vitest with the arguments given, ending as it does", () => {
    const result = runScript(["run", "src/config.test.ts"]);

    assert.equal(result.status, 3);
    assert.equal(result.stdout, "run src/config.test.ts with 2\n");
  });

  it("says what went wrong and fails when it can't wait for a turn", () => {
    const notAFolder = join(folder, "file");
    writeFileSync(notAFolder, "");

    const result = runScript(["run"], { TMPDIR: notAFolder });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /^error: /);
  });
});
