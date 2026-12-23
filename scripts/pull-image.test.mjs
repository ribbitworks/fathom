// SPDX-License-Identifier: Apache-2.0

// Tests of scripts/lib.sh's pull_image_retrying and pull_scanner_images, with a stand-in for docker
// on the path that logs what it is asked to do: an image already here isn't pulled, a pull that
// fails is tried again, the pull fails once every try has, and the security report goes on, naming
// a scanner it could not pull.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));
const image = "example/scanner:1.0@sha256:0000";

// Stands in for docker: an image is here when STUB_PRESENT names it, a pull of an image
// STUB_FAIL_IMAGE names always fails, and other pulls fail until STUB_FAILED_PULLS have.
const stubDocker = `#!/usr/bin/env bash
printf '%s\\n' "$*" >>"$STUB_LOG"
case " $* " in
  *" image inspect "*) [[ " \${STUB_PRESENT:-} " == *" \${3%%@*} "* ]] ;;
  *" pull "*)
    [[ -z "\${STUB_FAIL_IMAGE:-}" || " $* " != *"$STUB_FAIL_IMAGE"* ]] || exit 1
    [ "$(grep -c '^pull ' "$STUB_LOG")" -gt "\${STUB_FAILED_PULLS:-0}" ] ;;
  *) exit 1 ;;
esac
`;

let work;
let bin;
let log;

function bash(command, environment = {}) {
  const result = spawnSync(
    "bash",
    ["-c", `set -euo pipefail; source scripts/lib.sh && ${command}`],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH ?? ""}`,
        STUB_LOG: log,
        FATHOM_PULL_WAIT_SECONDS: "0",
        ...environment,
      },
    },
  );
  const pulls = readFileSync(log, "utf8")
    .split("\n")
    .filter((line) => line.startsWith("pull "));
  return { ...result, pulls };
}

// The scanners' images without their digests, read from scripts/lib.sh so the test follows the
// versions Renovate updates there.
function scanners() {
  return bash(
    'printf "%s\\n" "${fathom_trivy_image%%@*}" "${fathom_gitleaks_image%%@*}" "${fathom_semgrep_image%%@*}"',
  )
    .stdout.trim()
    .split("\n");
}

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "fathom-pull-image-"));
  bin = join(work, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "docker"), stubDocker);
  chmodSync(join(bin, "docker"), 0o755);
  log = join(work, "docker.log");
  writeFileSync(log, "");
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

describe("pulling an image", () => {
  const pull = (environment) =>
    bash(`pull_image_retrying '${image}'`, environment);

  it("doesn't pull an image already here", () => {
    const result = pull({ STUB_PRESENT: "example/scanner:1.0" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.pulls, []);
  });

  it("pulls a missing image once when the pull works", () => {
    const result = pull();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.pulls, [`pull --quiet ${image}`]);
  });

  it("tries again after a failed pull, saying so", () => {
    const result = pull({ STUB_FAILED_PULLS: "2" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.pulls.length, 3);
    assert.ok(
      result.stderr.includes(
        "Could not pull example/scanner:1.0; trying again in 0 seconds",
      ),
      result.stderr,
    );
    assert.equal(result.stdout, "");
  });

  it("fails once every try has", () => {
    const result = pull({ STUB_FAILED_PULLS: "3" });
    assert.equal(result.status, 1);
    assert.equal(result.pulls.length, 3);
  });
});

describe("pulling the security report's scanners", () => {
  it("pulls each scanner not already here", () => {
    const [trivy, gitleaks, semgrep] = scanners();
    writeFileSync(log, "");
    const result = bash("pull_scanner_images", { STUB_PRESENT: gitleaks });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(
      result.pulls.map((call) => call.replace(/@.*/, "")),
      [`pull --quiet ${trivy}`, `pull --quiet ${semgrep}`],
    );
  });

  it("names a scanner it could not pull, and pulls the others", () => {
    const [trivy, gitleaks, semgrep] = scanners();
    writeFileSync(log, "");
    const result = bash("pull_scanner_images", { STUB_FAIL_IMAGE: gitleaks });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(
      result.stdout.includes(
        `Could not pull ${gitleaks}, so its scans may not complete`,
      ),
      result.stdout,
    );
    for (const scanner of [trivy, semgrep])
      assert.ok(
        result.pulls.some((call) => call.includes(scanner)),
        result.pulls.join("\n"),
      );
  });
});
