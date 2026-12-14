// SPDX-License-Identifier: Apache-2.0

// Tests of deciding a merge queue group's parts: whether the server tests and the container tests
// run; and the lines the command prints for the Check workflow.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  needsContainerTests,
  serverTestsNeeded,
} from "./merge-queue-parts.mjs";
import { testsFor } from "./test-changed.mjs";

const command = fileURLToPath(
  new URL("merge-queue-parts.mjs", import.meta.url),
);

// A workspace shaped as Fathom's: the server and the web app both depend on the shared package.
const workspace = new Map(
  Object.entries({
    "apps/server": { dependsOn: ["packages/shared"], hasTests: true },
    "apps/web": { dependsOn: ["packages/shared"], hasTests: true },
    "packages/db": { dependsOn: [], hasTests: true },
    "packages/shared": { dependsOn: [], hasTests: true },
  }),
);

const choose = (paths) => testsFor(paths, { workspace, exists: () => true });

describe("whether a merge queue group runs the server tests", () => {
  it("runs them all when its changes reach any of them", () => {
    for (const path of [
      "apps/server/src/people.ts",
      "apps/server/vitest.config.ts",
      "packages/shared/src/dates.ts",
      "pnpm-lock.yaml",
    ]) {
      assert.equal(serverTestsNeeded([path], choose), "all", path);
    }
  });

  it("runs them all when the server's own files, a removed test among them, the database, the test databases' set-up or a workflow changed, whatever imports it", () => {
    for (const path of [
      "packages/db/src/schema-changes.ts",
      "packages/db/migrations/0100_example.sql",
      "packages/test-utils/src/clone.ts",
      "apps/server/src/removed-thing.test.ts",
      ".github/actions/setup/action.yml",
      ".github/workflows/check.yml",
    ]) {
      assert.equal(serverTestsNeeded([path], choose), "all", path);
    }
  });

  it("runs none when its changes reach none of them", () => {
    for (const path of [
      "apps/web/src/app.tsx",
      "docs/help/lists.md",
      "scripts/release.mjs",
      "README.md",
    ]) {
      assert.equal(serverTestsNeeded([path], choose), "none", path);
    }
  });
});

describe("whether a merge queue group runs the container tests", () => {
  it("does when what the images are built from or the container tests import changed", () => {
    for (const path of [
      "deploy/docker/postgres/Dockerfile",
      "deploy/backup.sh",
      "deploy/compose.yaml",
      "scripts/container-tests/containers.test.mjs",
      "pnpm-lock.yaml",
      "apps/server/src/people.ts",
      "apps/web/src/app.tsx",
      "docs/help/lists.md",
      "packages/db/migrations/0100_example.sql",
      "packages/shared/src/files.ts",
      "packages/test-utils/src/https.ts",
    ]) {
      assert.equal(needsContainerTests(["README.md", path]), true, path);
    }
  });

  it("does for every source the app's image copies and every file the container tests import", () => {
    const repository = fileURLToPath(new URL("..", import.meta.url));
    const dockerfile = readFileSync(
      join(repository, "deploy/docker/app/Dockerfile"),
      "utf8",
    );
    const copied = [...dockerfile.matchAll(/^COPY (?!--from)(.+) \S+$/gmu)]
      .flatMap(([, sources]) => sources.split(" "))
      .map((source) =>
        statSync(join(repository, source)).isDirectory()
          ? `${source}/fictional.ts`
          : source,
      );
    const testsFolder = join(repository, "scripts/container-tests");
    const imported = readdirSync(testsFolder)
      .filter((name) => name.endsWith(".mjs"))
      .flatMap((name) =>
        [
          ...readFileSync(join(testsFolder, name), "utf8").matchAll(
            /from "(\.\.?\/[^"]+)"/gu,
          ),
        ].map(([, path]) => relative(repository, resolve(testsFolder, path))),
      );
    assert.ok(copied.length > 0 && imported.length > 0);
    for (const path of [...copied, ...imported])
      assert.equal(needsContainerTests([path]), true, path);
  });

  it("doesn't when only tests, scripts or documents changed", () => {
    assert.equal(
      needsContainerTests([
        "apps/server/src/people.test.ts",
        "apps/web/src/app.test.tsx",
        "scripts/release.mjs",
        "docs/design/checks-and-ci.md",
      ]),
      false,
    );
  });
});

describe("the command", () => {
  let repository;

  function git(...args) {
    const result = spawnSync("git", args, {
      cwd: repository,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }

  function write(path, contents = "fictional\n") {
    mkdirSync(dirname(join(repository, path)), { recursive: true });
    writeFileSync(join(repository, path), contents);
  }

  const run = (...args) =>
    spawnSync("node", [command, ...args], {
      cwd: repository,
      encoding: "utf8",
    });

  beforeEach(() => {
    repository = mkdtempSync(join(tmpdir(), "fathom-merge-queue-parts-"));
    git("init", "--quiet");
    git("config", "user.email", "tester@example.test");
    git("config", "user.name", "Fictional Tester");
    write("README.md");
    git("add", ".");
    git("commit", "--quiet", "-m", "start");
  });

  afterEach(() => {
    rmSync(repository, { recursive: true, force: true });
  });

  it("prints the server tests and whether the container tests run, from the changes since the base", () => {
    const base = git("rev-parse", "HEAD");
    write("packages/db/migrations/0100_example.sql");
    git("add", ".");
    git("commit", "--quiet", "-m", "migration");
    const result = run(base);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "server-tests=all\ncontainer-tests=true\n");
  });

  it("prints that neither is needed when only a script changed", () => {
    const base = git("rev-parse", "HEAD");
    write("scripts/release.mjs");
    git("add", ".");
    git("commit", "--quiet", "-m", "script");
    const result = run(base);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "server-tests=none\ncontainer-tests=false\n");
  });

  it("fails, naming its use, without a base", () => {
    const result = run();
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Usage: merge-queue-parts\.mjs <base commit>/);
  });

  it("fails when the base can't be found", () => {
    const result = run("no-such-base");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^error: /);
  });
});
