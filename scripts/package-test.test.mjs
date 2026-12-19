// SPDX-License-Identifier: Apache-2.0

// Tests of scripts/package-test.mjs: a package's whole run waiting for a check's turn with its share
// of the cores, a run naming files going ahead on a few workers, and runs within a turn as asked.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
    run: (given) => {
      runs.push(given);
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
  it("is told by a path or a test file's name, not by options or their values", () => {
    assert.equal(namesFiles(["run", "src/config.test.ts"]), true);
    assert.equal(namesFiles(["run", "config.test.tsx"]), true);
    assert.equal(namesFiles(["run", "--coverage.enabled=false"]), false);
    assert.equal(namesFiles(["run", "-t", "refuses an address"]), false);
  });
});
