// SPDX-License-Identifier: Apache-2.0

// Tests updating Fathom from the previous release, as Installing Fathom's Updating sets out: the
// release's own Compose file and published images, filled with its own seed data, then updated to
// the images built here. Run with 'pnpm test:containers'.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { cloneName } from "../../packages/test-utils/src/clone.ts";
import {
  commitsSince,
  defaultGit,
  formatVersion,
  latestFullRelease,
  latestPublishedRelease,
  nextIsPatch,
  releaseImagesPublished,
} from "../release.mjs";
import {
  comparableSchema,
  parseTables,
  tablesQuery,
  updateProblems,
} from "../update-check.mjs";
import {
  asDatabaseRole,
  compose,
  freePort,
  httpsRequest,
  installation,
  prepareFolder,
  releaseImages,
  repositoryRoot,
  sql,
} from "./test-stack.mjs";

const git = (args) => defaultGit(args, repositoryRoot);
const tags = git(["tag", "--list", "v*", "--merged", "HEAD"]).split("\n");
const released = latestFullRelease(tags) !== undefined;

// Copies of the repository running these tests at once never replace each other's containers.
const project = cloneName("fathom-update-test", repositoryRoot);
// The seeded account every role's pages are open to.
const seededAccount = "superuser@fathom.test";

// The newest full release whose images are published, and whether the next release is a patch.
let previous;
let patch;
let prepared;
let updated;
let seedPassword;
let databaseBefore;
let databaseAfter;

// Publishes the database's port on this computer alone, so the release's seed can reach it. Docker
// publishes no port on an internal network, so the database joins one of its own.
function writeDatabaseReach(folder, port) {
  const file = join(folder, "reach-database.yaml");
  writeFileSync(
    file,
    `services:
  postgres:
    networks:
      - app-db
      - reach-database
    ports:
      - "127.0.0.1:${String(port)}:5432"
networks:
  reach-database: {}
`,
  );
  return file;
}

function extractRelease(folder) {
  const source = join(folder, "previous-release");
  mkdirSync(source);
  execFileSync(
    "bash",
    [
      "-c",
      'set -o pipefail; git -C "$1" archive "$2" | tar -x -C "$3"',
      "extract",
      repositoryRoot,
      previous.tag,
      source,
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  return source;
}

// Adds the release's own fictional data, as the application role, as its 'pnpm db:seed' does.
function seedRelease(source, target, databasePort) {
  execFileSync(
    "pnpm",
    ["install", "--frozen-lockfile", "--filter", "@fathom/seed..."],
    { cwd: source, stdio: ["ignore", "ignore", "pipe"] },
  );
  const passwordFile = join(target.folder, "seed-password");
  writeFileSync(passwordFile, seedPassword);
  execFileSync("node", ["packages/seed/src/seed.ts", "seed"], {
    cwd: source,
    stdio: ["ignore", "ignore", "pipe"],
    env: {
      ...process.env,
      FATHOM_PUBLIC_URL: `https://localhost:${String(target.port)}`,
      FATHOM_AUTH_SECRET_FILE: join(target.secrets, "fathom_auth_secret"),
      FATHOM_SEED_PASSWORD_FILE: passwordFile,
      FATHOM_DB_HOST: "127.0.0.1",
      FATHOM_DB_PORT: String(databasePort),
      FATHOM_DB_NAME: "fathom",
      FATHOM_DB_USER: "fathom_app",
      FATHOM_DB_PASSWORD_FILE: join(target.secrets, "fathom_app_password"),
    },
  });
}

// The database's schema and every table's rows, read as the superuser, who sees them all.
function readDatabase(target) {
  return {
    schema: comparableSchema(
      asDatabaseRole(target, "postgres", "pg_dump", "--schema-only"),
    ),
    tables: parseTables(sql(target, tablesQuery, "postgres")),
  };
}

describe(
  "updating from the previous release",
  { skip: !released && "There is no full release yet" },
  () => {
    before(
      async () => {
        const tried = [];
        previous = latestPublishedRelease(tags, (release) => {
          tried.push(release.tag);
          return releaseImagesPublished(
            formatVersion(release),
            releaseImages.registry,
          );
        });
        assert.ok(
          previous,
          `No full release's images are in ${releaseImages.registry}: tried ${tried.join(", ")}`,
        );
        patch = nextIsPatch(previous, commitsSince(git, previous));
        prepared = await prepareFolder("update-test");
        seedPassword = randomBytes(24).toString("base64url");
        const source = extractRelease(prepared.folder);
        const databasePort = await freePort();
        const reach = writeDatabaseReach(prepared.folder, databasePort);
        const release = installation(prepared, project, {
          images: {
            composeFile: join(source, "deploy/compose.yaml"),
            ...releaseImages,
            tag: formatVersion(previous),
          },
          extraFiles: [reach],
        });
        updated = installation(prepared, project, { extraFiles: [reach] });
        // A run killed part way leaves its containers and data, which this one mustn't start from.
        compose(updated, "down", "--volumes", "--remove-orphans");
        compose(release, "pull", "--quiet");
        compose(release, "up", "--no-build", "--detach", "--wait");
        seedRelease(source, release, databasePort);
        // Stopped, so nothing changes the database between reading it and updating it.
        compose(release, "stop", "proxy", "app");
        databaseBefore = readDatabase(release);
        // Read once the migrations have run, before the application starts and tidies its files.
        compose(updated, "build");
        compose(updated, "up", "--detach", "--wait", "postgres");
        compose(updated, "run", "--rm", "migrate");
        databaseAfter = readDatabase(updated);
        compose(updated, "up", "--detach", "--wait");
      },
      { timeout: 1_800_000 },
    );

    after(() => {
      try {
        if (updated !== undefined)
          compose(updated, "down", "--volumes", "--remove-orphans");
      } finally {
        if (prepared !== undefined)
          rmSync(prepared.folder, { recursive: true, force: true });
      }
    });

    it("keeps every row, and in a patch changes nothing in the database", () => {
      assert.ok(Number(databaseBefore.tables.get("fathom.people")?.rows) > 0);
      assert.deepEqual(
        updateProblems(databaseBefore, databaseAfter, { patch }),
        [],
        patch
          ? "A patch changes nothing in the database, as Checks and CI's The Update Test sets out"
          : "Every table keeps its rows, as Checks and CI's The Update Test sets out",
      );
    });

    it("ran the change's migrations, then stopped", () => {
      const [line] = compose(
        updated,
        "ps",
        "--all",
        "--format",
        "json",
        "migrate",
      )
        .trim()
        .split("\n");
      assert.equal(JSON.parse(line).ExitCode, 0);
    });

    it("signs in a seeded account, and shows it the people kept", async () => {
      const origin = `https://localhost:${String(prepared.port)}`;
      const signedIn = await httpsRequest(
        updated,
        prepared.certificate,
        "/api/auth/sign-in/email",
        {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body: JSON.stringify({
            email: seededAccount,
            password: seedPassword,
          }),
        },
      );
      assert.equal(signedIn.statusCode, 200, signedIn.body);
      const cookie = (signedIn.headers["set-cookie"] ?? [])
        .map((header) => header.split(";")[0])
        .join("; ");
      const people = await httpsRequest(
        updated,
        prepared.certificate,
        "/api/people",
        { headers: { origin, cookie } },
      );
      assert.equal(people.statusCode, 200, people.body);
      assert.ok(
        JSON.parse(people.body).people.length > 0,
        "The seeded people must be shown",
      );
    });
  },
);
