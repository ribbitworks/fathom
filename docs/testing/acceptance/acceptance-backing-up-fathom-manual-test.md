---
title: "Manual Test: Acceptance, Backing Up Fathom"
category: "How-To"
audience: "Contributors"
applies_to: ["deploy/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/operations/backing-up-fathom.md", "docs/testing/acceptance/acceptance-installing-fathom-manual-test.md", "docs/testing/acceptance/acceptance-reading-the-plan-manual-test.md"]
last_updated: "2026-12-04"
---

# Manual Test: Acceptance, Backing Up Fathom

## Scope

Verifies that Fathom's database is backed up with age, tested, restored onto a new installation, and found there with its accounts and data, by following [Backing Up Fathom](../../operations/backing-up-fathom.md).

It is the last acceptance test. Folders on the machine stand in for the key holder's machine and the storage off the host.

## Test Environment

What [Reading the Plan](acceptance-reading-the-plan-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, in a desktop web browser.
- One new terminal.
- [age](https://github.com/FiloSottile/age#installation) and [rclone](https://rclone.org/install/) installed.
- No `~/fathom-key-holder` or `~/fathom-storage` folder.
- A plain text editor.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md) made this account:

- **Executive:** `vera.marlow@fathom.test`, shown in Fathom as `Vera Marlow`, with the password `fictional vera password`

## Common Procedures

This test uses [Start Again](../manual-test-basics.md#start-again) and [Prepare the Installation](acceptance-installing-fathom-manual-test.md#prepare-the-installation). Every command runs in the **Terminal**. This test adds:

### This Test's Values

Use these in place of the document's, in every step that follows it:

| In the document | In this test |
| --- | --- |
| The host, and its `/srv/fathom` | This machine, and `~/fathom-install` |
| The key holder's machine, and its `/srv/fathom` | This machine, and `~/fathom-key-holder` |
| `release=v0.1.0` | `release=` and the release under test |
| `sudo`, when making a folder | Nothing: leave it out |
| `rclone config`, and the storage `offsite:fathom-backups` | No `rclone config`, and the folder `$HOME/fathom-storage` |

In both `backup.env` files, set `FATHOM_POSTGRES_IMAGE` to the release under test, as the document says.

In `~/fathom-install/backup.env`, also set:

```text
FATHOM_BACKUP_METHOD=age
FATHOM_BACKUP_REMOTE=$HOME/fathom-storage
FATHOM_BACKUP_DIR=$HOME/fathom-install/backups
FATHOM_BACKUP_PUBLIC_KEY=$HOME/fathom-install/backup-public-key.txt
```

In `~/fathom-key-holder/backup.env`, also set:

```text
FATHOM_BACKUP_METHOD=age
FATHOM_BACKUP_REMOTE=$HOME/fathom-storage
FATHOM_BACKUP_PRIVATE_KEY=$HOME/fathom-key-holder/fathom-backup-key.txt
```

### Remove the Backups

Run after the last test case. This deletes the key pair and every backup this test made.

1. Run:

   ```sh
   rm -rf ~/fathom-key-holder ~/fathom-storage
   ```

2. Confirm that `ls ~/fathom-storage` says there is no such folder.

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses. This test adds:

- **Terminal:** the terminal of the Test Environment.
- **The document:** [Backing Up Fathom](../../operations/backing-up-fathom.md), whose sections the steps name.

## Test Cases

Run the test cases in order, in about 30 minutes, straight after [Reading the Plan](acceptance-reading-the-plan-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. Where a step can't be followed as the document says, write under its notes what had to change.

### BACKUP-01: Fathom Is Backed Up

**Account:** Executive, `vera.marlow@fathom.test`, the same as READ-09 in [Reading the Plan](acceptance-reading-the-plan-manual-test.md); the first test case.

**Preconditions:** Reading the Plan run just before.

- [ ] `A4D7` Follow [Getting the Script](../../operations/backing-up-fathom.md#getting-the-script) on the host.
  - **Expected:**
    - `ls ~/fathom-install` lists `backup.sh` and `backup.env` among its files.
    - No command prints an error.
  - **Notes:**

- [ ] `61CE` Run `mkdir -m 700 ~/fathom-key-holder`, go into that folder, and follow the first step of [Setting Up age](../../operations/backing-up-fathom.md#setting-up-age).
  - **Expected:** A line says "Public key:" followed by a key starting `age1`.
  - **Notes:**

- [ ] `F20B` Follow the rest of Setting Up age, stopping before the first backup.
  - **Expected:** `cat ~/fathom-install/backup-public-key.txt` prints the key starting `age1`.
  - **Notes:**

- [ ] `3F4B` Follow [Making the First Backup](../../operations/backing-up-fathom.md#making-the-first-backup), and wait for the next prompt.
  - **Expected:**
    - A line says "Backed up Fathom to" followed by a file whose name ends in `.dump.age`.
    - The last line says "Copied it to" followed by the path of `~/fathom-storage`.
    - No line says "error".
  - **Notes:**

### BACKUP-02: The Backup Passes the Restore Test

**Account:** Executive, `vera.marlow@fathom.test`, the same as BACKUP-01.

**Preconditions:** BACKUP-01 done.

- [ ] `C9B3` Follow [Testing That Backups Restore](../../operations/backing-up-fathom.md#testing-that-backups-restore) with age, on the key holder's machine, without scheduling it.
  - **Expected:**
    - Tables are listed with their number of rows, among them `features|3` and `users|9`.
    - The last line says "The restore test passed", with today's date in UTC.
  - **Notes:**

### BACKUP-03: The Backup Is Restored Onto a New Installation

**Account:** None, changed from BACKUP-02: the installation the Executive is signed in to is removed.

**Preconditions:** BACKUP-02 done.

- [ ] `7C10` Run Start Again in the Terminal.
  - **Expected:** `docker compose ls --all` lists no project named `fathom`.
  - **Notes:**

- [ ] `5BC0` Follow the first step of [Restoring From age, gpg or restic](../../operations/backing-up-fathom.md#from-age-gpg-or-restic), running Prepare the Installation for it, then pulling the images.
  - **Expected:**
    - The Terminal is in `~/fathom-install`, whose `secrets` folder holds six new files.
    - No line says "Error" or "denied".
  - **Notes:**

- [ ] `E651` Follow its step that starts only the database, and wait for the next prompt.
  - **Expected:** The last line names `fathom-postgres-1`, with no line saying "Error".
  - **Notes:**

- [ ] `49CB` Follow its step that downloads `backup.sh`.
  - **Expected:** `ls ~/fathom-install` lists `backup.sh` among its files.
  - **Notes:**

- [ ] `8F96` Restore the newest backup, and wait for the next prompt. The two machines are one here, so instead of the document's command with `ssh`, run `~/fathom-key-holder/backup.sh decrypt | ~/fathom-install/backup.sh restore`.
  - **Expected:**
    - The last line says "Restored the backup".
    - No line says "error".
  - **Notes:**

- [ ] `1D7C` Follow its step that starts Fathom, and wait for the next prompt.
  - **Expected:** The last lines name `fathom-postgres-1`, `fathom-migrate-1`, `fathom-app-1` and `fathom-proxy-1`, with no line saying "Error".
  - **Notes:**

### BACKUP-04: The Data Is There

**Account:** Executive, `vera.marlow@fathom.test`, changed from BACKUP-03.

**Preconditions:** BACKUP-03 done.

- [ ] `DD28` Open the web address `https://localhost:10443` in the browser.
  - **Expected:** The **Sign in** page shows.
  - **Notes:**

- [ ] `6A99` Sign in as the Executive, `vera.marlow@fathom.test`, with the password `fictional vera password`.
  - **Expected:**
    - Fathom opens with the left-hand menu, and asks for no new password.
    - The top bar's right end shows `Vera Marlow`.
  - **Notes:**

- [ ] `4E8B` Select the **Features** page in the left-hand menu.
  - **Expected:** The table lists three features: `Fictional Tide Tables`, `Fictional Gauge Alerts` and `Fictional Lamp Schedule`.
  - **Notes:**

- [ ] `0048` Select the **Accounts** page in the left-hand menu.
  - **Expected:** The table lists nine accounts, each "Active".
  - **Notes:**

- [ ] `FA60` Select the **Access history** page in the left-hand menu.
  - **Expected:** The newest entry is `Vera Marlow` signing in, with the entries from before the backup under it.
  - **Notes:**

**Afterwards:** Run Remove the Backups, then [Start Again](../manual-test-basics.md#start-again) to end the run.
