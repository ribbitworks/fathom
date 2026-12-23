// SPDX-License-Identifier: Apache-2.0

// Tests for release versions: reading and ordering tags, finding the newest release, reading commit
// subjects, and the version a release takes, implied by its commits or named on the command line.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  chosenVersion,
  compareReleases,
  latestFullRelease,
  latestPublishedRelease,
  latestRelease,
  nextIsPatch,
  nextVersion,
  parseArguments,
  parseCommit,
  parseReleaseTag,
  releaseImagesPublished,
} from "./release.mjs";

const newestReleaseCommand = fileURLToPath(
  new URL("newest-release.mjs", import.meta.url),
);

const commit = (subject, body = "") => ({ subject, body });
const v = (tag) => parseReleaseTag(tag);
const types = (...subjects) => subjects.map((s) => parseCommit(commit(s)));

describe("release tags", () => {
  it("reads versions and pre-releases", () => {
    assert.deepEqual(parseReleaseTag("v1.2.3-rc.1"), {
      tag: "v1.2.3-rc.1",
      major: 1,
      minor: 2,
      patch: 3,
      pre: ["rc", "1"],
    });
  });

  it("ignores tags that are not releases", () => {
    for (const tag of ["v1.2", "1.2.3", "v01.2.3", "v1.2.3-01", "vnext"])
      assert.equal(parseReleaseTag(tag), undefined, tag);
  });

  it("orders releases as semantic versioning does", () => {
    const ordered = [
      "v0.9.0",
      "v0.10.0-1",
      "v0.10.0-2",
      "v0.10.0-alpha",
      "v0.10.0-alpha.1",
      "v0.10.0-beta",
      "v0.10.0",
      "v0.10.1",
      "v1.0.0",
    ].map(parseReleaseTag);
    const sorted = [...ordered].reverse().sort(compareReleases);
    assert.deepEqual(sorted, ordered);
    assert.equal(compareReleases(ordered[3], ordered[3]), 0);
  });

  it("puts numbers before words and orders words as text, either way round", () => {
    const [one, alpha, beta] = ["v1.0.0-1", "v1.0.0-alpha", "v1.0.0-beta"].map(
      parseReleaseTag,
    );
    assert.ok(compareReleases(alpha, one) > 0);
    assert.ok(compareReleases(one, alpha) < 0);
    assert.ok(compareReleases(beta, alpha) > 0);
    assert.ok(compareReleases(alpha, beta) < 0);
  });

  it("picks the latest release tag and skips others", () => {
    assert.equal(
      latestRelease(["v0.2.0", "v0.10.0", "v0.11.0-x.y.01", "vtest", ""]).tag,
      "v0.10.0",
    );
    assert.equal(latestRelease([""]), undefined);
  });

  it("picks the latest full release, leaving out newer pre-releases", () => {
    assert.equal(
      latestFullRelease(["v0.2.0", "v0.10.0", "v0.11.0-rc.1", "vtest"]).tag,
      "v0.10.0",
    );
    assert.equal(latestFullRelease(["v0.1.0-rc.1", "latest"]), undefined);
  });

  it("starts from the newest full release that is published, asking newest first until one is", () => {
    const asked = [];
    const published = (release) => {
      asked.push(release.tag);
      return release.tag !== "v1.0.1";
    };

    const chosen = latestPublishedRelease(
      ["v1.0.0", "v1.0.1", "v0.9.0", "v1.1.0-rc.1", "vtest"],
      published,
    );

    assert.equal(chosen?.tag, "v1.0.0");
    assert.deepEqual(asked, ["v1.0.1", "v1.0.0"]);
  });

  it("finds a release's images published only when the registry has every one", () => {
    const looked = [];
    const registry = (missing) => (name) => {
      looked.push(name);
      return name.includes(missing)
        ? { status: 1, stderr: "manifest unknown\n" }
        : { status: 0, stderr: "" };
    };

    assert.equal(
      releaseImagesPublished("1.0.0", "registry.test", registry("none")),
      true,
    );
    assert.deepEqual(looked, [
      "registry.test/fathom-app:1.0.0",
      "registry.test/fathom-postgres:1.0.0",
      "registry.test/fathom-proxy:1.0.0",
    ]);
    assert.equal(
      releaseImagesPublished("1.0.1", "registry.test", registry("proxy")),
      false,
    );
  });

  it("says why it couldn't look a release's images up, rather than pass the release over", () => {
    assert.throws(
      () =>
        releaseImagesPublished("1.0.0", "registry.test", () => ({
          status: 1,
          stderr: "error pinging v2 registry: no such host\n",
        })),
      {
        message:
          "Could not look up registry.test/fathom-app:1.0.0: error pinging v2 registry: no such host",
      },
    );
    assert.throws(
      () =>
        releaseImagesPublished("1.0.0", "registry.test", () => ({
          status: null,
          error: new Error("spawnSync docker ENOENT"),
        })),
      { message: /^Could not look up .*: Error: spawnSync docker ENOENT$/ },
    );
  });

  it("starts from none when no full release is published", () => {
    assert.equal(
      latestPublishedRelease(["v1.0.0", "v1.1.0-rc.1"], () => false),
      undefined,
    );
    assert.equal(
      latestPublishedRelease([], () => true),
      undefined,
    );
  });

  it("prints the latest full release from tags on standard input, or nothing before the first", () => {
    const newest = (input) =>
      spawnSync("node", [newestReleaseCommand], { input, encoding: "utf8" });
    assert.equal(newest("v0.1.0\nv0.2.0\nv0.3.0-rc.1\n").stdout, "v0.2.0\n");
    const none = newest("v0.1.0-rc.1\n");
    assert.equal(none.status, 0);
    assert.equal(none.stdout, "");
  });
});

describe("commit subjects", () => {
  it("reads the type and the text after it", () => {
    assert.deepEqual(parseCommit(commit("fix: date the seed data")), {
      type: "fix",
      breaking: false,
      text: "date the seed data",
    });
  });

  it("marks a breaking change by ! after the type", () => {
    assert.equal(parseCommit(commit("feat!: drop old links")).breaking, true);
  });

  it("marks a breaking change by BREAKING CHANGE: in the body", () => {
    const body = "- Rename the setting\nBREAKING CHANGE: old name is gone";
    assert.equal(parseCommit(commit("refactor: rename", body)).breaking, true);
  });

  it("keeps a subject without a type as other", () => {
    assert.deepEqual(parseCommit(commit("Initial commit")), {
      type: "other",
      breaking: false,
      text: "Initial commit",
    });
  });
});

describe("next version", () => {
  it("is 0.1.0 with no release tag yet", () => {
    assert.deepEqual(nextVersion(undefined, types("fix: a")), {
      major: 0,
      minor: 1,
      patch: 0,
    });
  });

  it("raises the minor and resets the patch for a feat or ui", () => {
    for (const subject of ["feat: a", "ui: a"])
      assert.deepEqual(nextVersion(v("v0.3.2"), types("fix: b", subject)), {
        major: 0,
        minor: 4,
        patch: 0,
      });
  });

  it("raises the patch for anything else", () => {
    assert.deepEqual(
      nextVersion(v("v0.3.2"), types("fix: a", "docs: b", "chore: c")),
      { major: 0, minor: 3, patch: 3 },
    );
  });

  it("raises the minor for a breaking change before 1.0.0", () => {
    assert.deepEqual(nextVersion(v("v0.3.2"), types("fix!: a")), {
      major: 0,
      minor: 4,
      patch: 0,
    });
  });

  it("raises the major for a breaking change from 1.0.0", () => {
    assert.deepEqual(nextVersion(v("v1.3.2"), types("fix!: a")), {
      major: 2,
      minor: 0,
      patch: 0,
    });
  });

  it("releases the version a pre-release led to", () => {
    assert.deepEqual(nextVersion(v("v0.4.0-rc.1"), types("feat: a")), {
      major: 0,
      minor: 4,
      patch: 0,
    });
  });
});

describe("whether the next release is a patch", () => {
  const previous = parseReleaseTag("v1.0.0");

  it("is after fixes, documents and chores alone", () => {
    assert.equal(
      nextIsPatch(previous, types("fix: a", "docs: b", "chore: c")),
      true,
    );
  });

  it("is with no commits since", () => {
    assert.equal(nextIsPatch(previous, []), true);
  });

  it("isn't after a feature or a change to the interface", () => {
    for (const subject of ["feat: a", "ui: a"])
      assert.equal(nextIsPatch(previous, types("fix: b", subject)), false);
  });

  it("isn't after a breaking change", () => {
    assert.equal(nextIsPatch(previous, types("fix!: a")), false);
  });
});

describe("a version named for a release", () => {
  it("is taken in place of the one interface fixes imply", () => {
    assert.deepEqual(
      chosenVersion("1.0.2", v("v1.0.1"), types("fix: a", "ui: b")),
      v("v1.0.2"),
    );
  });

  it("may be later than the one the commits imply", () => {
    assert.equal(chosenVersion("2.0.0", v("v1.0.1"), types("fix: a")).major, 2);
  });

  it("is taken for the first release", () => {
    assert.equal(
      chosenVersion("1.0.0", undefined, types("feat: a")).tag,
      "v1.0.0",
    );
  });

  it("may be the version a pre-release led to", () => {
    assert.equal(
      chosenVersion("1.1.0", v("v1.1.0-rc.1"), types("fix: a")).tag,
      "v1.1.0",
    );
  });

  it("is refused when it isn't a full version", () => {
    for (const text of ["1.0", "v1.0.2", "01.0.2"])
      assert.throws(() => chosenVersion(text, v("v1.0.1"), types("fix: a")), {
        message: `Cannot release: ${text} is not a version such as 1.0.2.`,
      });
  });

  it("is refused for a candidate, which is tagged by hand", () => {
    assert.throws(
      () => chosenVersion("1.0.2-rc.1", v("v1.0.1"), types("fix: a")),
      { message: /1\.0\.2-rc\.1 is a candidate, which is tagged by hand/ },
    );
  });

  it("is refused when it isn't after the latest release or candidate", () => {
    for (const text of ["1.0.1", "1.0.0"])
      assert.throws(() => chosenVersion(text, v("v1.0.1"), types("fix: a")), {
        message: `Cannot release: ${text} is not after v1.0.1.`,
      });
    assert.throws(
      () => chosenVersion("1.0.2", v("v1.1.0-rc.1"), types("fix: a")),
      { message: "Cannot release: 1.0.2 is not after v1.1.0-rc.1." },
    );
  });

  it("is refused below what a breaking change needs", () => {
    assert.throws(() => chosenVersion("1.1.0", v("v1.0.1"), types("fix!: a")), {
      message: "Cannot release: a breaking change needs 2.0.0 or later.",
    });
    assert.equal(
      chosenVersion("2.0.0", v("v1.0.1"), types("fix!: a")).tag,
      "v2.0.0",
    );
  });
});

describe("the command line", () => {
  it("reads a dry run, a tag and a named version", () => {
    assert.deepEqual(parseArguments([]), {
      dryRun: false,
      tag: false,
      chosen: undefined,
    });
    assert.deepEqual(parseArguments(["--dry-run", "--version", "1.0.2"]), {
      dryRun: true,
      tag: false,
      chosen: "1.0.2",
    });
    assert.deepEqual(parseArguments(["--tag", "--dry-run"]), {
      dryRun: true,
      tag: true,
      chosen: undefined,
    });
  });

  it("refuses a version for a tag, a missing version and unknown words", () => {
    for (const args of [
      ["--version"],
      ["--version", "--dry-run"],
      ["--version", "1.0.2", "--version", "1.0.3"],
      ["--tag", "--version", "1.0.2"],
      ["--patch"],
      ["1.0.2"],
    ])
      assert.equal(parseArguments(args), undefined, args.join(" "));
  });
});
