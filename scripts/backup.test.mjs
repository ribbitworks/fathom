// SPDX-License-Identifier: Apache-2.0

// Tests of deploy/backup.sh with stand-ins for the commands it runs: what it keeps and copies, what it
// refuses, and that a failed dump leaves nothing that looks like a backup.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../deploy/backup.sh", import.meta.url));

let root;

function command(name, body) {
  const path = join(root, "bin", name);
  writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(path, 0o755);
}

function backup(...args) {
  return spawnSync("bash", [join(root, "backup.sh"), ...args], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}` },
  });
}

const kept = (folder) => readdirSync(join(root, "backups", folder));

const copied = () => readFileSync(join(root, "copied"), "utf8");

function useMethod(method) {
  const settings = join(root, "backup.env");
  writeFileSync(
    settings,
    readFileSync(settings, "utf8").replace("METHOD=age", `METHOD=${method}`),
  );
}

// The day the stand-in for date gives, in the middle of the week.
const today = "20260107";

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "fathom-backup-"));
  mkdirSync(join(root, "bin"));
  copyFileSync(source, join(root, "backup.sh"));
  writeFileSync(
    join(root, "backup.env"),
    [
      "FATHOM_BACKUP_METHOD=age",
      `FATHOM_BACKUP_DIR='${join(root, "backups")}'`,
      "FATHOM_BACKUP_REMOTE=offsite:fictional",
      "FATHOM_BACKUP_PUBLIC_KEY=public-key.txt",
      "FATHOM_BACKUP_PRIVATE_KEY=private-key.txt",
      "FATHOM_BACKUP_KEEP_DAILY=2",
      "FATHOM_POSTGRES_IMAGE=fictional-image",
      "RESTIC_REPOSITORY=sftp:storage:fictional",
    ].join("\n"),
  );
  command(
    "date",
    `case "$*" in
      *"+%Y%m%dT"*) echo ${today}T021500Z ;;
      *"%G"*) echo 2026-W02 ;;
      *"%u"*) echo 3 ;;
      *"-2 days"*) echo 20260105 ;;
      *"+1 days"*) echo 20260108 ;;
    esac`,
  );
  command("docker", 'printf "fictional dump"');
  command("age", "printf 'encrypted: '; cat");
  command("rclone", `printf '%s\\n' "$*" >>'${join(root, "copied")}'`);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("backing up to files", () => {
  it("keeps only the encrypted dump, and copies it off the host", () => {
    const { status, stderr } = backup("run");
    assert.equal(status, 0, stderr);
    const [name, ...others] = kept("daily");
    assert.deepEqual(others, []);
    assert.equal(name, `fathom-${today}T021500Z.dump.age`);
    assert.equal(
      readFileSync(join(root, "backups/daily", name), "utf8"),
      "encrypted: fictional dump",
    );
    assert.deepEqual(kept("weekly"), ["fathom-2026-W02.dump.age"]);
    assert.match(
      copied(),
      /offsite:fictional\/daily\n.*offsite:fictional\/weekly/,
    );
  });

  it("leaves no file, removes none and copies nothing when the dump fails part way", () => {
    mkdirSync(join(root, "backups/daily"), { recursive: true });
    const earlier = ["1", "2", "3"].map(
      (day) => `fathom-2026010${day}T000000Z.dump.age`,
    );
    for (const name of earlier)
      writeFileSync(join(root, "backups/daily", name), "earlier");
    command("docker", 'printf "half a dump"; exit 1');
    assert.notEqual(backup("run").status, 0);
    assert.deepEqual(kept("daily"), earlier);
    assert.deepEqual(kept("weekly"), []);
    assert.deepEqual(kept(".").sort(), ["daily", "weekly"]);
    assert.equal(existsSync(join(root, "copied")), false);
  });

  it("removes the oldest backups past the number kept", () => {
    mkdirSync(join(root, "backups/daily"), { recursive: true });
    for (const day of ["1", "2"])
      writeFileSync(
        join(root, `backups/daily/fathom-2026010${day}T000000Z.dump.age`),
        "earlier",
      );
    assert.equal(backup("run").status, 0);
    assert.equal(kept("daily").length, 2);
    assert.ok(kept("daily").includes("fathom-20260102T000000Z.dump.age"));
  });

  it("fails when the copy off the host fails", () => {
    command("rclone", "exit 1");
    assert.notEqual(backup("run").status, 0);
    assert.equal(kept("daily").length, 1);
  });

  it("encrypts with gpg when that is chosen", () => {
    useMethod("gpg");
    command("gpg", "printf 'gpg: '; cat");
    assert.equal(backup("run").status, 0);
    const [name] = kept("daily");
    assert.equal(
      readFileSync(join(root, "backups/daily", name), "utf8"),
      "gpg: fictional dump",
    );
  });
});

describe("backing up with restic or pgBackRest", () => {
  it("has restic run the dump, so a failed one makes no backup", () => {
    useMethod("restic");
    command("restic", `printf '%s\\n' "$*" >>'${join(root, "copied")}'`);
    assert.equal(backup("run").status, 0);
    assert.match(copied(), /--stdin-from-command .*backup\.sh dump/);
    assert.match(copied(), /forget .*--keep-daily 2 /);
  });

  it("moves aside what pgBackRest's repository no longer holds, never deleting it", () => {
    useMethod("pgbackrest");
    const { status, stderr } = backup("run");
    assert.equal(status, 0, stderr);
    assert.match(
      copied(),
      /^sync --backup-dir offsite:fictional\/pgbackrest-removed\/20260107T021500Z /,
    );
  });

  it("copies between backups only for pgBackRest", () => {
    assert.notEqual(backup("copy").status, 0);
    useMethod("pgbackrest");
    assert.equal(backup("copy").status, 0);
  });
});

describe("restoring", () => {
  it("fails, saying why, where Fathom already holds tables", () => {
    command(
      "docker",
      'cat >/dev/null; echo "error: Restore only onto a new installation" >&2; exit 1',
    );
    const { status, stdout, stderr } = backup("restore");
    assert.notEqual(status, 0);
    assert.match(stderr, /only onto a new installation/);
    assert.doesNotMatch(stdout, /Restored/);
  });
});

describe("testing that a backup restores", () => {
  // Stands in for a throwaway database whose restored tables hold these rows.
  function restoresTo(rows, loadStatus = 0) {
    command(
      "docker",
      `case "$*" in
        *"pg_restore"*) cat >/dev/null; exit ${String(loadStatus)} ;;
        *"tuples-only"*) cat >/dev/null; printf '${rows.join("\\n")}\\n' ;;
      esac`,
    );
  }

  function newestFrom(day) {
    command(
      "rclone",
      `case "$1" in lsf) echo "fathom-${day}T000000Z.dump.age" ;; *) printf backup ;; esac`,
    );
  }

  it("passes when the newest backup loads, and fails when a history has since lost rows", () => {
    newestFrom(today);
    restoresTo(["access_history|20", "change_sets|5", "users|2"]);
    const first = backup("test");
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /restore test passed/);

    restoresTo(["access_history|19", "change_sets|5", "users|2"]);
    const second = backup("test");
    assert.notEqual(second.status, 0);
    assert.match(second.stderr, /19 rows in access_history/);
  });

  // Records how the throwaway database is asked whether it is ready, standing in for one that is.
  function polled() {
    const asked = join(root, "polled");
    command(
      "docker",
      `case "$*" in
        *"pg_isready"*) printf '%s\\n' "$*" >>'${asked}' ;;
        *"pg_restore"*) cat >/dev/null ;;
        *"tuples-only"*) cat >/dev/null; printf 'access_history|1\\nchange_sets|1\\nusers|1\\n' ;;
      esac`,
    );
    return () => (existsSync(asked) ? readFileSync(asked, "utf8") : "");
  }

  it("asks the throwaway database whether it is ready as the application's role, over the network", () => {
    newestFrom(today);
    const asked = polled();
    const { status, stderr } = backup("test");
    assert.equal(status, 0, stderr);
    assert.match(asked(), /pg_isready .*--host 127\.0\.0\.1\b/);
    assert.match(asked(), /--username fathom_app\b/);
    assert.match(asked(), /--dbname fathom\b/);
  });

  it("asks a pgBackRest restore whether it is ready as the application's role, on its local socket", () => {
    useMethod("pgbackrest");
    mkdirSync(join(root, "pgbackrest"));
    newestFrom(today);
    const asked = polled();
    const { stderr } = backup("test");
    assert.match(asked(), /--username fathom_app\b/, stderr);
    assert.match(asked(), /--dbname fathom\b/, stderr);
    assert.doesNotMatch(asked(), /--host/);
  });

  it("fails when the backup doesn't load, holds no accounts, or is old", () => {
    newestFrom(today);
    restoresTo(["access_history|20", "change_sets|5", "users|2"], 1);
    assert.notEqual(backup("test").status, 0);

    restoresTo(["access_history|20", "change_sets|5", "users|0"]);
    assert.match(backup("test").stderr, /no rows in users/);

    newestFrom("20260101");
    assert.match(backup("test").stderr, /more than 2 days ago/);

    newestFrom("20260109");
    assert.match(backup("test").stderr, /in the future/);
  });
});
