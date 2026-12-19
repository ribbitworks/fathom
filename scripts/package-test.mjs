// SPDX-License-Identifier: Apache-2.0

// Runs one package's tests with Vitest, as its test script: the whole package in a check's turn on
// this computer, test files named on a few workers at once, and as asked within a check's turn.

import { realpathSync } from "node:fs";
import { availableParallelism } from "node:os";
import { relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkRuns, holdsCheckTurn, inCheckTurn } from "./check-turn.mjs";
import { workersFor } from "./package-tests.mjs";
import { jobLimitSeconds, runCommand } from "./run-command.mjs";

const repositoryRoot = realpathSync(
  fileURLToPath(new URL("..", import.meta.url)),
);

// Enough for a few test files, which most such runs name, without slowing the runs in a turn.
export const namedFileWorkers = 2;

// Whether the arguments name test files by their file names. A folder or a part of a name can match
// much of the package, so it runs as the whole package does.
export const namesFiles = (args) =>
  args.some((arg) => !arg.startsWith("-") && /\.test\.[cm]?[jt]sx?$/.test(arg));

// How the run goes: in a turn or not, and with how many workers, unless the environment says.
export function planOf(
  args,
  folder,
  environment = process.env,
  cores = availableParallelism(),
) {
  if (holdsCheckTurn(environment)) return { turn: false };
  const turn = !namesFiles(args);
  const workers = turn ? workersFor(folder, cores, [folder]) : namedFileWorkers;
  return {
    turn,
    workers: environment.VITEST_MAX_WORKERS || String(workers),
  };
}

const runVitest = (args, environment) =>
  runCommand("vitest", args, environment, {
    limitSeconds: jobLimitSeconds(environment),
  });

export async function runPackageTest(
  args,
  {
    folder = relative(repositoryRoot, realpathSync(process.cwd())),
    environment = process.env,
    cores = availableParallelism(),
    slots = checkRuns,
    run = runVitest,
  } = {},
) {
  const { turn, workers } = planOf(args, folder, environment, cores);
  const given =
    workers === undefined
      ? environment
      : { ...environment, VITEST_MAX_WORKERS: workers };
  const running = (marked) => run(args, marked);
  return turn
    ? inCheckTurn(running, { slots, environment: given })
    : running(given);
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
