// SPDX-License-Identifier: Apache-2.0

// Runs the tests a change can affect, checking the coverage of the source files changed, as the
// Testing Standards' Running Tests sets out. Usage: node scripts/test-changed.mjs [--uncommitted]
// [--unit] [--without-types]

import { existsSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { inCheckTurn } from "./check-turn.mjs";
import { changedPaths, sharedStandards } from "./changed-paths.mjs";
import { databaseTests } from "./database-tests.mjs";
import { runPackageTests, runPnpm } from "./package-tests.mjs";
import { packageGroups, workspaceManifests } from "./workspace.mjs";

export const serverApp = "apps/server";
const webApp = "apps/web";
const helpPages = "docs/help/";
// Gathers the Help pages, so it stands for each of them, a removed one included, which no test
// could import.
const helpPagesModule = `${webApp}/src/help-pages.ts`;

const scriptOrModule = /\.(?:[cm]?[jt]s|tsx)$/;
// The packages' coverage settings measure their TypeScript source, and leave out its tests.
const typeScriptSource = /\.tsx?$/;
export const typeScriptTest = /\.test\.tsx?$/;

// Whether a changed path is documentation alone, which no test reads; Help pages are built into the
// web app, so they are not.
export function isDocumentation(path) {
  return (
    !path.startsWith(helpPages) &&
    (path.endsWith(".md") ||
      path.startsWith("docs/") ||
      path === sharedStandards)
  );
}

// The scripts that start the packages' tests, whose own tests stub that out, so a change to one runs
// every package's tests to show they still start.
const packageTestRunners = new Set([
  "scripts/check-turn.mjs",
  "scripts/package-tests.mjs",
  "scripts/run-command.mjs",
  "scripts/test-changed.mjs",
  "scripts/workspace.mjs",
]);

// Whether only the script tests can reach a changed path: the scripts' own Node.js modules and their
// tests, and the files in .github/, which no package reads. Shell scripts are not, since the
// packages' tests run some, such as scripts/lib.sh to build the test database.
function reachedByScriptTestsAlone(path) {
  return (
    (path.startsWith("scripts/") &&
      path.endsWith(".mjs") &&
      !packageTestRunners.has(path)) ||
    path.startsWith(".github/")
  );
}

// The workspace package a path is part of, such as apps/server, or undefined outside the packages.
function packageOf(path) {
  if (path.startsWith(helpPages)) return webApp;
  const [group, name, ...rest] = path.split("/");
  return packageGroups.includes(group) && rest.length > 0
    ? `${group}/${name}`
    : undefined;
}

// Whether the tests that import this file are all the tests it can affect. Vitest also reruns every
// test when a file it loads itself, such as a test setup file, changes.
function reachedByImports(path) {
  if (path.startsWith(helpPages)) return true;
  const owner = packageOf(path);
  return (
    owner !== undefined &&
    path.startsWith(`${owner}/src/`) &&
    scriptOrModule.test(path)
  );
}

// The workspace's packages, by folder: the folders of the packages each depends on, and whether it
// has tests.
export function readWorkspace(manifests = workspaceManifests()) {
  const folderOf = new Map(
    manifests.map(({ folder, manifest }) => [manifest.name, folder]),
  );
  return new Map(
    manifests.map(({ folder, manifest }) => [
      folder,
      {
        dependsOn: Object.keys({
          ...manifest.dependencies,
          ...manifest.devDependencies,
        })
          .map((name) => folderOf.get(name))
          .filter((dependency) => dependency !== undefined),
        hasTests: manifest.scripts?.test !== undefined,
      },
    ]),
  );
}

// These package folders and every package depending on them, directly or through others.
function withDependents(folders, workspace) {
  const found = new Set(folders);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [folder, { dependsOn }] of workspace) {
      if (!found.has(folder) && dependsOn.some((one) => found.has(one))) {
        found.add(folder);
        grew = true;
      }
    }
  }
  return found;
}

// The changed source files whose coverage GitHub's check measures, as their package's coverage
// settings choose, in packages with tests. A changed or removed test stands for the source file
// beside it, which it may have covered alone.
function coveredBy(code, { workspace, exists }) {
  const sources = code
    .filter((path) => {
      const owner = packageOf(path);
      return (
        owner !== undefined &&
        workspace.get(owner)?.hasTests === true &&
        path.startsWith(`${owner}/src/`) &&
        typeScriptSource.test(path)
      );
    })
    .flatMap((path) =>
      typeScriptTest.test(path)
        ? [".ts", ".tsx"].map((ending) => path.replace(typeScriptTest, ending))
        : [path],
    )
    .filter((path) => exists(path));
  return [...new Set(sources)].sort();
}

const withTests = (folders, workspace) =>
  [...folders].filter((folder) => workspace.get(folder)?.hasTests).sort();

// The tests to run for these changed paths: none, or the script tests with the package folders
// whose every test runs, which is all of them for most changes outside the packages, those whose
// tests run only when they import a changed file, and the source files whose coverage is checked.
export function testsFor(
  paths,
  { workspace = readWorkspace(), exists = existsSync } = {},
) {
  const changed = paths.filter((path) => !isDocumentation(path));
  const code = changed.filter((path) => !reachedByScriptTestsAlone(path));
  if (code.some((path) => packageOf(path) === undefined))
    return {
      kind: "everything",
      whole: withTests(workspace.keys(), workspace),
      related: [],
      files: [],
      covered: coveredBy(code, { workspace, exists }),
    };
  if (changed.length === 0) return { kind: "none" };
  const covered = coveredBy(code, { workspace, exists });
  const imported = code.filter(reachedByImports);
  const wholly = withDependents(
    code.filter((path) => !reachedByImports(path)).map(packageOf),
    workspace,
  );
  const files = [
    ...new Set([
      ...imported
        .map((path) => (path.startsWith(helpPages) ? helpPagesModule : path))
        // A removed file runs nothing of its own, since whatever imported it changed too.
        .filter((path) => exists(path)),
      // Every test importing a covered file runs, so its coverage is measured as on GitHub.
      ...covered,
    ]),
  ].sort();
  const importing = [...withDependents(files.map(packageOf), workspace)].filter(
    (folder) => !wholly.has(folder),
  );
  return {
    kind: "packages",
    whole: withTests(wholly, workspace),
    related: withTests(importing, workspace),
    files,
    covered,
  };
}

// The tests to run for the command's arguments, with --uncommitted counting only the work not yet
// committed; whether to check the types too, unless --without-types says another job does, as the
// check before a push's own does; and whether to run the unit tests alone, with --unit. Throws on an
// unknown argument.
export function testsForArguments(
  args,
  listChanged = changedPaths,
  choose = testsFor,
) {
  const { values } = parseArgs({
    args,
    options: {
      uncommitted: { type: "boolean", default: false },
      unit: { type: "boolean", default: false },
      "without-types": { type: "boolean", default: false },
    },
  });
  return {
    tests: choose(listChanged({ uncommitted: values.uncommitted })),
    checkTypes: !values["without-types"],
    unitAlone: values.unit,
  };
}

const filtersFor = (folders) =>
  folders.flatMap((folder) => ["--filter", `./${folder}`]);

const coverage = [
  "--coverage",
  "--coverage.reporter=text",
  "--coverage.skipFull",
];

// Vitest's arguments checking the coverage of a package's covered files alone, against the
// thresholds its settings set, or none when it holds none of them.
function coverageArguments(folder, covered) {
  const own = covered
    .filter((path) => path.startsWith(`${folder}/`))
    .map((path) => path.slice(folder.length + 1));
  return own.length === 0
    ? []
    : [...coverage, ...own.map((path) => `--coverage.include=${path}`)];
}

// Vitest's option for a run whose tests are all left out.
const passing = "--passWithNoTests";

// Runs Vitest's command in the packages, side by side, on these files if any, with the coverage
// arguments each is given: those given the same together, so each run checks its own files. Says
// whether all passed.
async function inPackages(
  folders,
  {
    command,
    files = [],
    coverageFor,
    leftOutOf = () => [],
    runPackages,
    environment,
    sharing,
  },
) {
  const runs = new Map();
  for (const folder of folders) {
    const leftOut = leftOutOf(folder).map((path) => `--exclude=${path}`);
    const given = [
      ...coverageFor(folder),
      ...(leftOut.length > 0 && !command.includes(passing) ? [passing] : []),
      ...leftOut,
    ];
    const key = given.join(" ");
    runs.set(key, {
      withoutDatabases: leftOut.length > 0,
      coverage: given,
      folders: [...(runs.get(key)?.folders ?? []), folder],
    });
  }
  // Every run ends before the group does; one that threw throws for the group, once all have ended.
  const ended = await Promise.allSettled(
    [...runs.values()].map(
      ({ coverage: given, folders: some, withoutDatabases }) =>
        runPackages(
          [
            ...filtersFor(some),
            "--parallel",
            "--no-bail",
            "exec",
            "vitest",
            ...command,
            ...given,
            ...files,
          ],
          {
            environment: withoutDatabases
              ? { ...environment, FATHOM_TEST_DATABASES: "none" }
              : environment,
            ...sharing,
          },
        ),
    ),
  );
  const thrown = ended.find((result) => result.status === "rejected");
  if (thrown !== undefined) throw thrown.reason;
  return ended.every(
    (result) => result.status === "fulfilled" && result.value === true,
  );
}

const apps = [serverApp, webApp];

// The packages a change reaches only through packages both apps use, such as packages/shared, which
// nearly every test imports: they run their unit tests alone, and GitHub the rest.
export function reachedThroughShared(tests, workspace = readWorkspace()) {
  const reachedBy = new Map(
    tests.files
      .map(packageOf)
      .map((owner) => [owner, withDependents([owner], workspace)]),
  );
  return tests.related.filter((folder) => {
    const through = [...reachedBy].filter(([, reached]) => reached.has(folder));
    return (
      through.length > 0 &&
      through.every(
        ([owner, reached]) =>
          owner !== folder &&
          !apps.includes(owner) &&
          apps.every((app) => reached.has(app)),
      )
    );
  });
}

// The cores the script tests and the type check take beside the package tests: measured at 1.3 and
// 1.7 on average, as Checks and CI's Sharing the Machine records.
const coresBeside = 2;

// Runs the tests chosen, and the type check unless told not to, once no other copy of the repository
// is running a check, unless there are none, and says whether they passed, naming any part that
// failed. The script tests, the type check and both groups of package tests run side by side, so the
// turn is held only as long as the longest of them, with the cores left shared among the packages.
export async function runTests(
  tests,
  {
    checkTypes = true,
    unitAlone = false,
    inTurn = inCheckTurn,
    run = runPnpm,
    runPackages = runPackageTests,
    needingDatabase = databaseTests,
    root = process.cwd(),
    cores = availableParallelism(),
  } = {},
) {
  if (tests.kind === "none") {
    console.log("==> Only documentation changed, so no tests run");
    return true;
  }
  return inTurn(async (environment) => {
    console.log(
      tests.kind === "everything"
        ? "==> Files outside the packages changed, so every test runs"
        : "==> Testing the scripts and the packages a change can affect",
    );
    const parts = [["Script tests", run(["test:scripts"], environment)]];
    // The tests compile without checking types, so the type check GitHub's check runs is run too;
    // its build is incremental, checking again only what changed.
    // The type check covers the packages alone, not the scripts.
    if (checkTypes && (tests.whole.length > 0 || tests.related.length > 0)) {
      console.log("==> Checking the types");
      parts.push(["Types", run(["typecheck"], environment)]);
    }
    const tested = [...tests.whole, ...tests.related];
    const unitAloneIn = unitAlone ? tested : reachedThroughShared(tests);
    const leftOutOf = (folder) =>
      unitAloneIn.includes(folder) ? needingDatabase(folder, root) : [];
    // A package without its database tests has little to run, so the rest share its cores.
    const sharing = {
      running: tested.filter((folder) => leftOutOf(folder).length === 0),
      cores: cores - coresBeside,
    };
    const shortened = unitAloneIn.filter(
      (folder) => leftOutOf(folder).length > 0,
    );
    if (shortened.length > 0)
      console.log(
        `==> Leaving out the tests of ${shortened.join(", ")} that need a database, which GitHub's check runs`,
      );
    // Tests left out may cover a changed file alone, so its coverage is shown, not checked.
    const coverageShown = (given) =>
      unitAlone && given.length > 0
        ? [...given, "--coverage.thresholds=false"]
        : given;
    const covering = tests.covered.join(", ");
    if (covering !== "")
      console.log(
        `==> ${unitAlone ? "Showing" : "Checking"} the coverage of ${covering}`,
      );
    if (tests.whole.length > 0) {
      console.log(
        `==> Every ${unitAlone ? "unit " : ""}test of ${tests.whole.join(", ")}, with all their coverage`,
      );
      // Settings, dependencies or files outside the source can change any file's coverage.
      parts.push([
        `Every test of ${tests.whole.join(", ")}`,
        inPackages(tests.whole, {
          command: ["run"],
          coverageFor: () => coverageShown(coverage),
          leftOutOf,
          runPackages,
          environment,
          sharing,
        }),
      ]);
    }
    if (tests.related.length > 0) {
      console.log(
        `==> The tests of ${tests.related.join(", ")} that import ${tests.files.join(", ")}`,
      );
      parts.push([
        `The importing tests of ${tests.related.join(", ")}`,
        inPackages(tests.related, {
          command: ["related", "--run", passing],
          files: tests.files.map((file) => resolve(root, file)),
          coverageFor: (folder) =>
            coverageShown(coverageArguments(folder, tests.covered)),
          leftOutOf,
          runPackages,
          environment,
          sharing,
        }),
      ]);
    }
    // Every part ends before the turn is freed, a part that threw counting as failed.
    const ended = await Promise.allSettled(parts.map(([, part]) => part));
    const failed = parts.flatMap(([name], index) => {
      const result = ended.at(index);
      if (result?.status === "rejected") {
        const { reason } = result;
        console.error(
          `==> ${name}: ${reason instanceof Error ? reason.message : String(reason)}`,
        );
      }
      return result?.status === "fulfilled" && result.value === true
        ? []
        : [name];
    });
    if (failed.length > 0) console.log(`==> Failed: ${failed.join("; ")}`);
    return failed.length === 0;
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  let chosen;
  try {
    chosen = testsForArguments(process.argv.slice(2));
  } catch (error) {
    console.error(
      `error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(2);
  }
  try {
    const { tests, ...options } = chosen;
    process.exit((await runTests(tests, options)) ? 0 : 1);
  } catch (error) {
    console.error(
      `error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}
