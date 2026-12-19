// SPDX-License-Identifier: Apache-2.0

// Runs one package's tests with Vitest, as its test script. A run of the whole package waits for a
// check's turn on this computer and takes the package's share of the cores; a run naming test files
// goes ahead at once on a few workers. Within a check's turn it runs as it is asked.
// Usage, from a package's folder: node ../../scripts/package-test.mjs <vitest arguments>

import { availableParallelism } from "node:os";
import { relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkRuns, holdsCheckTurn, inCheckTurn } from "./check-turn.mjs";
import { workersFor } from "./package-tests.mjs";
import { runCommand } from "./run-command.mjs";

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));

// Enough for a few test files, which most such runs name, without slowing the runs in a turn.
export const namedFileWorkers = 2;

// Whether the arguments name test files, by a path or a test file's extension, rather than run the
// whole package.
export const namesFiles = (args) =>
  args.some(
    (arg) =>
      !arg.startsWith("-") &&
      (arg.includes("/") || /\.test\.[cm]?[jt]sx?$/.test(arg)),
  );

// How the run goes: in a turn or not, and with how many workers, unless the environment says.
export function planOf(
  args,
  folder,
  environment = process.env,
  cores = availableParallelism(),
) {
  if (holdsCheckTurn(environment)) return { turn: false };
  const workers = namesFiles(args)
    ? namedFileWorkers
    : workersFor(folder, cores, [folder]);
  return {
    turn: !namesFiles(args),
    workers: environment.VITEST_MAX_WORKERS || String(workers),
  };
}

export async function runPackageTest(
  args,
  {
    folder = relative(repositoryRoot, process.cwd()),
    environment = process.env,
    cores = availableParallelism(),
    slots = checkRuns,
    run = (given) => runCommand("vitest", args, given),
  } = {},
) {
  const { turn, workers } = planOf(args, folder, environment, cores);
  const given =
    workers === undefined
      ? environment
      : { ...environment, VITEST_MAX_WORKERS: workers };
  return turn ? inCheckTurn(run, { slots, environment: given }) : run(given);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    process.exit(await runPackageTest(process.argv.slice(2)));
  } catch (error) {
    console.error(
      `error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}
