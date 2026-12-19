// SPDX-License-Identifier: Apache-2.0

// Tests of scripts/package-tests.mjs: waiting for a check's turn, workers per package, choosing
// packages, and pnpm failing to start.

import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { checkRuns } from "./check-turn.mjs";
import {
  runPackageTests,
  packagesNamed,
  runPnpm,
  workersFor,
} from "./package-tests.mjs";

let folder;
let reports;
let runs;

// The workspace's packages, by folder and name, as package.json files give them.
const manifests = [
  { folder: "apps/server", manifest: { name: "@fathom/server" } },
  { folder: "apps/web", manifest: { name: "@fathom/web" } },
];
const everyLong = ["apps/server", "apps/web", "packages/db", "packages/seed"];

function options(passes = true) {
  return {
    slots: {
      ...checkRuns,
      atOnce: 1,
      folder,
      retryMilliseconds: 5,
      report: (message) => reports.push(message),
    },
    run: (args, environment) => {
      runs.push({ args, environment });
      return passes;
    },
    environment: {},
  };
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "fathom-package-tests-"));
  reports = [];
  runs = [];
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe("running package tests", () => {
  it("waits while another copy runs a check, saying so at once, then runs, saying how long it waited", async () => {
    // Given another running copy holding the turn
    writeFileSync(
      join(folder, "slot-0"),
      `${String(process.pid)}:held:/work/fathom-3`,
    );

    // When package tests are asked for
    const running = runPackageTests(["--recursive", "test"], options());
    while (reports.length === 0) await delay(5);

    // Then they say what they wait for, run once a turn is free, and free it after
    assert.deepEqual(reports, [
      `Waiting to run a check; the slots in ${folder} are held by process ${String(process.pid)} (/work/fathom-3)`,
    ]);
    assert.deepEqual(runs, []);
    rmSync(join(folder, "slot-0"));
    assert.equal(await running, true);
    assert.deepEqual(
      runs.map(({ args }) => args),
      [["--recursive", "test"]],
    );
    assert.match(reports[1] ?? "", /^Waited \d+s to run a check$/);
    assert.deepEqual(readdirSync(folder), []);
  });

  it("says when they fail, without a word of waiting when nobody else runs them", async () => {
    assert.equal(await runPackageTests(["test"], options(false)), false);
    assert.deepEqual(reports, []);
  });

  it("gives each package its share of the computer's workers, unless told how many, an empty setting saying nothing", async () => {
    await runPackageTests(["test"], options());
    await runPackageTests(["test"], {
      ...options(),
      environment: { VITEST_MAX_WORKERS: "7" },
    });
    await runPackageTests(["test"], {
      ...options(),
      environment: { VITEST_MAX_WORKERS: "" },
    });
    const perPackage = String(workersFor(undefined));
    assert.deepEqual(
      runs.map(({ environment }) => environment.VITEST_MAX_WORKERS),
      [perPackage, "7", perPackage],
    );
  });

  it("runs at once within a check's turn", async () => {
    // Given the turn held by the check that runs these tests
    writeFileSync(join(folder, "slot-0"), `${String(process.pid)}:held`);

    // When that check runs package tests
    const passed = await runPackageTests(["test"], {
      ...options(),
      environment: { FATHOM_CHECK_SLOT: "1" },
    });

    // Then they run without waiting
    assert.equal(passed, true);
    assert.deepEqual(reports, []);
  });

  it("shares a turn's part of the cores but two by how much work each package's tests are, giving each at least one", () => {
    const shares = (cores) =>
      everyLong.map((each) => workersFor(each, cores, everyLong));

    assert.deepEqual(shares(18), [4, 2, 1, 1]);
    assert.deepEqual(shares(10), [2, 1, 1, 1]);
    assert.deepEqual(shares(1), [1, 1, 1, 1]);
    // Packages run together, not told apart, take an equal share each.
    assert.equal(workersFor(undefined, 18), 2);
  });

  it("shares them among fewer when fewer of those packages run, and all of them when none does", () => {
    const both = ["apps/server", "apps/web"];

    assert.equal(workersFor("apps/web", 18, ["apps/web"]), 8);
    assert.equal(workersFor("apps/server", 18, both), 4);
    assert.equal(workersFor("apps/web", 18, both), 3);
    assert.equal(workersFor("packages/shared", 18, both), 1);
    assert.equal(workersFor("packages/shared", 18, ["packages/shared"]), 8);
    // One left out of those running long takes as little as the least.
    assert.equal(workersFor("apps/server", 18, ["apps/web"]), 1);
  });

  it("gives a package starting test databases no more workers than were measured", () => {
    assert.equal(workersFor("apps/server", 34, ["apps/server"]), 12);
  });

  it("runs each package chosen once on its own, with its own workers", async () => {
    const passed = await runPackageTests(
      [
        ...["--filter", "./apps/server", "--filter", "./apps/web"],
        ...["--filter", "@fathom/web", "--parallel"],
      ],
      { ...options(), cores: 18 },
    );

    assert.equal(passed, true);
    assert.deepEqual(
      runs.map(({ args, environment }) => [
        ...args,
        environment.VITEST_MAX_WORKERS,
      ]),
      [
        ["--filter", "./apps/server", "--parallel", "4"],
        ["--filter", "./apps/web", "--parallel", "3"],
      ],
    );
  });

  it("fails when any package does, once every one has ended, even where one throws", async () => {
    const both = ["--filter", "./apps/server", "--filter", "./apps/web"];
    const ended = [];
    const running = (webRuns) =>
      runPackageTests(both, {
        ...options(),
        run: async (args) => {
          if (args.includes("./apps/web")) return webRuns();
          await delay(20);
          ended.push("server");
          return true;
        },
      });

    assert.equal(await running(() => false), false);
    await assert.rejects(
      running(() => {
        throw new Error("no memory");
      }),
      new Error("no memory"),
    );
    assert.deepEqual(ended, ["server", "server"]);
  });

  it("runs every package on its own for a script each runs where it has it", async () => {
    await runPackageTests(["--recursive", "--if-present", "test"], options());

    assert.ok(runs.length > everyLong.length);
    assert.ok(runs.every(({ args }) => args[0] === "--filter"));
  });

  it("reads the packages its options choose by folder, with or without a closing slash, or by name", () => {
    assert.deepEqual(packagesNamed(["--filter", "./apps/web/"], manifests), [
      "apps/web",
    ]);
    assert.deepEqual(
      packagesNamed(
        ["-F", "@fathom/server", "--filter=./apps/web", "test"],
        manifests,
      ),
      ["apps/server", "apps/web"],
    );
  });

  it("names none when its options choose none, or any it can't name", () => {
    for (const args of [
      ["--recursive", "test"],
      ["--filter=!@fathom/seed"],
      ["--filter", "./apps/*"],
      ["--filter", "@fathom/web..."],
      ["--filter", "./apps/server..."],
    ]) {
      assert.equal(packagesNamed(args, manifests), undefined, args.join(" "));
    }
  });

  it("gives a run of the web app's tests alone a turn's part of the cores but two", async () => {
    await runPackageTests(["--filter", "./apps/web", "test"], {
      ...options(),
      cores: 18,
    });
    assert.equal(runs.at(-1)?.environment.VITEST_MAX_WORKERS, "8");
  });

  it("chooses the packages given after the script's name", async () => {
    await runPackageTests(
      [
        "--recursive",
        "test",
        "--filter",
        "@fathom/web",
        "-F",
        "@fathom/db",
        "--filter=!@fathom/seed",
        "--fail-if-no-match",
      ],
      options(),
    );
    assert.deepEqual(runs[0]?.args, [
      "--filter",
      "@fathom/web",
      "-F",
      "@fathom/db",
      "--filter=!@fathom/seed",
      "--fail-if-no-match",
      "--recursive",
      "test",
    ]);
  });

  it("refuses a filter with no package, before waiting its turn", async () => {
    await assert.rejects(
      runPackageTests(["test", "--filter"], options()),
      new Error("--filter needs a package, such as --filter @fathom/web"),
    );
    assert.deepEqual(runs, []);
    assert.deepEqual(reports, []);
  });

  it("says when pnpm cannot start", async (context) => {
    const problems = context.mock.method(console, "error", () => undefined);
    context.mock.method(console, "log", () => undefined);
    assert.equal(await runPnpm(["--version"], { PATH: folder }), false);
    assert.match(
      String(problems.mock.calls[0]?.arguments[0]),
      /^error: pnpm did not start: /,
    );
  });

  it("stops pnpm as hung, naming what it ran, once it runs past a check's job limit", async (context) => {
    const problems = context.mock.method(console, "error", () => undefined);
    context.mock.method(console, "log", () => undefined);
    writeFileSync(join(folder, "pnpm"), "#!/bin/sh\nexec /bin/sleep 30\n", {
      mode: 0o755,
    });
    const started = Date.now();
    assert.equal(
      await runPnpm(["test:changed"], {
        PATH: folder,
        FATHOM_CHECK_JOB_SECONDS: "1",
      }),
      false,
    );
    assert.ok(Date.now() - started < 10_000);
    assert.equal(
      problems.mock.calls[0]?.arguments[0],
      "==> pnpm test:changed ran past the 1s limit, so it was stopped",
    );
  });
});
