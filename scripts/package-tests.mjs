// SPDX-License-Identifier: Apache-2.0

// Runs package tests in a check's turn on this computer, with each package's workers limited.
// Usage: node scripts/package-tests.mjs <pnpm arguments>, such as --recursive test

import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";
import { checkRuns, inCheckTurn } from "./check-turn.mjs";
import { jobLimitSeconds, runCommand } from "./run-command.mjs";
import { workspaceManifests } from "./workspace.mjs";

// Runs pnpm with these arguments, saying whether it passed, stopping it as hung once it runs past a
// check's job limit, as it may hold the check's turn.
export async function runPnpm(args, environment = process.env) {
  console.log(`==> pnpm ${args.join(" ")}`);
  return (
    (await runCommand("pnpm", args, environment, {
      limitSeconds: jobLimitSeconds(environment),
    })) === 0
  );
}

// Measured, as Checks and CI's Sharing the Machine records.
const workOf = new Map([
  ["apps/server", 8],
  ["apps/web", 5],
  ["packages/db", 1],
  ["packages/seed", 2],
]);
const packagesRunningLong = [...workOf.keys()];
const packagesWithDatabases = new Set([
  "apps/server",
  "packages/db",
  "packages/seed",
]);
const databaseWorkersAtMost = 12;
const coresLeftFree = 2;

// A package's workers when these run side by side, by how much work its tests are, so one with more
// to do isn't left running alone on a few. Packages run together, with no folder to tell them apart,
// take an equal share each. Each check's turn takes its part of the cores, so the turns at once never
// ask for more than the computer has.
export function workersFor(
  folder,
  cores = availableParallelism(),
  running = packagesRunningLong,
) {
  const long = running.filter((each) => workOf.has(each));
  const work = long.reduce((sum, each) => sum + workOf.get(each), 0);
  const listed = long.includes(folder) ? workOf.get(folder) : 1;
  const own =
    folder === undefined ? work / Math.max(1, long.length) || 1 : listed;
  const share = Math.max(
    1,
    Math.floor(
      ((cores - coresLeftFree) * own) / checkRuns.atOnce / Math.max(own, work),
    ),
  );
  return folder === undefined || packagesWithDatabases.has(folder)
    ? Math.min(share, databaseWorkersAtMost)
    : share;
}

// pnpm's options that choose packages and take a package after them, and those that take none.
const selectorsWithPackage = new Set(["--filter", "-F"]);
const selectorsAlone = new Set(["--fail-if-no-match"]);

// pnpm's options that choose packages, the packages they name, and the other arguments. Throws when
// such an option is missing its package.
function readSelectors(args) {
  const selectors = [];
  const named = [];
  const rest = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = String(args.at(index));
    if (selectorsWithPackage.has(arg)) {
      const selected = args.at(index + 1);
      if (selected === undefined)
        throw new Error(`${arg} needs a package, such as ${arg} @fathom/web`);
      selectors.push(arg, String(selected));
      named.push(String(selected));
      index += 1;
    } else if (arg.startsWith("--filter=")) {
      selectors.push(arg);
      named.push(arg.slice("--filter=".length));
    } else if (selectorsAlone.has(arg)) selectors.push(arg);
    else rest.push(arg);
  }
  return { selectors, named, rest };
}

// The arguments with pnpm's options that choose packages moved first, since pnpm hands anything
// after a script's name to the script.
export function selectorsFirst(args) {
  const { selectors, rest } = readSelectors(args);
  return [...selectors, ...rest];
}

// The package folders pnpm's options name, by folder or by name, or undefined when they name none, or
// choose any this can't name, such as by a pattern, with its dependents, or by leaving one out.
export function packagesNamed(args, manifests = workspaceManifests()) {
  const folders = new Set(manifests.map(({ folder }) => folder));
  const folderOf = new Map(
    manifests.map(({ folder, manifest }) => [manifest.name, folder]),
  );
  const named = readSelectors(args).named.map((value) => {
    const path = value.replace(/^\.\//u, "").replace(/\/$/u, "");
    return folders.has(path) ? path : folderOf.get(value);
  });
  return named.length === 0 || named.includes(undefined)
    ? undefined
    : [...new Set(named)];
}

// The packages to run one by one, each with workers of its own: those named, or every one for a
// script each runs only where it has it. None where they can't all be told apart.
function packagesApart(args) {
  const { named, rest } = readSelectors(args);
  const everyPackage =
    named.length === 0 &&
    rest.includes("--recursive") &&
    rest.includes("--if-present");
  return everyPackage
    ? workspaceManifests().map(({ folder }) => folder)
    : (packagesNamed(args) ?? []);
}

// Runs pnpm with these arguments in a check's turn, as package tests use every core, each package on
// its own with its share of the workers, unless VITEST_MAX_WORKERS already says how many, and says
// whether all passed. The workers are shared among the packages chosen, or those `running` names when
// other packages run beside them, out of `cores`.
export async function runPackageTests(
  args,
  {
    slots,
    run = runPnpm,
    environment = process.env,
    running = packagesNamed(args) ?? packagesRunningLong,
    cores = availableParallelism(),
  } = {},
) {
  const apart = packagesApart(args);
  const { rest } = readSelectors(args);
  const runs =
    apart.length === 0
      ? [{ folder: undefined, ordered: selectorsFirst(args) }]
      : apart.map((folder) => ({
          folder,
          ordered: ["--filter", `./${folder}`, ...rest],
        }));
  return inCheckTurn(
    async (given) => {
      // Every run ends before the turn is freed, even where one throws.
      const ended = await Promise.allSettled(
        runs.map(async ({ folder, ordered }) =>
          run(ordered, {
            ...given,
            VITEST_MAX_WORKERS:
              given.VITEST_MAX_WORKERS ||
              String(workersFor(folder, cores, running)),
          }),
        ),
      );
      const thrown = ended.find(({ status }) => status === "rejected");
      if (thrown !== undefined) throw thrown.reason;
      return ended.every(({ value }) => value === true);
    },
    { slots, environment },
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    process.exit((await runPackageTests(process.argv.slice(2))) ? 0 : 1);
  } catch (problem) {
    console.error(
      `error: ${problem instanceof Error ? problem.message : String(problem)}`,
    );
    process.exit(1);
  }
}
