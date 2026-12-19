// SPDX-License-Identifier: Apache-2.0

// Prints, for the Check workflow, whether a group in the merge queue needs the server tests and the
// container tests, from what it changes since its base.
// Usage: node scripts/merge-queue-parts.mjs <base commit>

import { pathToFileURL } from "node:url";
import { changedPaths } from "./changed-paths.mjs";
import { decidesImageScan } from "./scan-inputs.mjs";
import { serverApp, testsFor, typeScriptTest } from "./test-changed.mjs";

// What can reach any server test whatever imports it: the server's own files, a removed test among
// them, which may have been the only one covering code merged since; the database's schema and
// access; the test databases' set-up, which Vitest's related tests don't follow; and the workflows
// and actions that run them.
const reachingEveryServerTest = [
  `${serverApp}/`,
  "packages/db/",
  "packages/test-utils/",
  ".github/",
];

// What the images are built from, as the app's Dockerfile copies it, and what the container tests
// import, beside what decides the image scan and the containers' own folder. Tests never ship.
const buildingOrTestingContainers = [
  "deploy/",
  "scripts/container-tests/",
  "scripts/release.mjs",
  "scripts/update-check.mjs",
  "apps/server/src/",
  "apps/web/",
  "docs/help/",
  "packages/db/",
  "packages/shared/src/",
  "packages/test-utils/src/",
];

const startsWithAny = (path, prefixes) =>
  prefixes.some((prefix) => path.startsWith(prefix));

// "all" when the group's changes can reach any server test, which then all run, split across
// runners as on a pull request, or "none". Running only the tests reached would take one runner,
// which a change to the data layer keeps busy far longer than the split takes.
export function serverTestsNeeded(paths, choose = testsFor) {
  if (paths.some((path) => startsWithAny(path, reachingEveryServerTest)))
    return "all";
  const tests = choose(paths);
  return tests.kind === "everything" ||
    (tests.kind === "packages" &&
      [...tests.whole, ...tests.related].includes(serverApp))
    ? "all"
    : "none";
}

export function needsContainerTests(paths) {
  return paths.some(
    (path) =>
      decidesImageScan(path) ||
      (startsWithAny(path, buildingOrTestingContainers) &&
        !typeScriptTest.test(path)),
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [base] = process.argv.slice(2);
  if (base === undefined || base === "") {
    console.error("error: Usage: merge-queue-parts.mjs <base commit>");
    process.exit(2);
  }
  try {
    const paths = changedPaths({ since: base });
    console.log(`server-tests=${serverTestsNeeded(paths)}`);
    console.log(`container-tests=${String(needsContainerTests(paths))}`);
  } catch (error) {
    console.error(
      `error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}
