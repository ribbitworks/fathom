---
title: "Manual Test: Acceptance, Backing Up Fathom"
category: "How-To"
audience: "Contributors"
applies_to: ["deploy/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/operations/backing-up-fathom.md", "docs/testing/acceptance/acceptance-installing-fathom-manual-test.md", "docs/testing/acceptance/acceptance-reading-the-plan-manual-test.md"]
last_updated: "2026-12-03"
---

# Manual Test: Acceptance, Backing Up Fathom

## Scope

Verifies that Fathom's database is backed up with age, restored onto a new installation, and found there with its accounts and data, as [Backing Up Fathom](../../operations/backing-up-fathom.md) describes.

It is the last acceptance test. Folders on the machine stand in for the key holder's machine and the storage off the host.

## Test Environment

What [Reading the Plan](acceptance-reading-the-plan-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, in a desktop web browser.
- One new terminal, open at the repository root, with the release under test checked out.
- [age](https://github.com/FiloSottile/age#installation) and [rclone](https://rclone.org/install/) installed.
- No `~/fathom-key-holder` or `~/fathom-storage` folder.
- A plain text editor.

## Test Accounts

[The Team's Accounts](acceptance-team-accounts-manual-test.md) made this account:

- **Executive:** `vera.marlow@fathom.test`, shown in Fathom as `Vera Marlow`, with the password `fictional vera password`

## Common Procedures

This test uses [Start Again](../manual-test-basics.md#start-again) and [Prepare the Installation](acceptance-installing-fathom-manual-test.md#prepare-the-installation). Every command runs in the **Terminal**. This test adds:

### Prepare the Backups

Run before the first test case. This makes a key pair in `~/fathom-key-holder`, and sets up `backup.sh` there and in `~/fathom-install`, to keep encrypted backups in `~/fathom-storage`.

1. Make the folders and the key pair:

   ```sh
   mkdir -m 700 ~/fathom-key-holder ~/fathom-storage
   age-keygen -o ~/fathom-key-holder/private-key.txt
   age-keygen -y ~/fathom-key-holder/private-key.txt >~/fathom-install/backup-public-key.txt
   ```

2. Copy the script, and write its settings:

   ```sh
   release="$(sed -n 's/^FATHOM_IMAGE_TAG=//p' ~/fathom-install/.env)"
   for folder in ~/fathom-install ~/fathom-key-holder; do
     cp deploy/backup.sh "$folder/backup.sh"
     cat >"$folder/backup.env" <<SETTINGS
   FATHOM_BACKUP_METHOD=age
   FATHOM_BACKUP_REMOTE="$HOME/fathom-storage"
   FATHOM_BACKUP_DIR="$HOME/fathom-install/backups"
   FATHOM_BACKUP_PUBLIC_KEY="$HOME/fathom-install/backup-public-key.txt"
   FATHOM_BACKUP_PRIVATE_KEY="$HOME/fathom-key-holder/private-key.txt"
   FATHOM_POSTGRES_IMAGE=ghcr.io/ribbitworks/fathom-postgres:$release
   SETTINGS
   done
   ```

3. Confirm that `ls ~/fathom-key-holder` lists three files: `backup.env`, `backup.sh` and `private-key.txt`.

### Remove the Backups

Run after the last test case. This deletes the key pair and every backup this test made.

1. Run:

   ```sh
   rm -rf ~/fathom-key-holder ~/fathom-storage
   ```

2. Confirm that `ls ~/fathom-storage` says there is no such folder.

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses. This test adds:

- **Terminal:** the terminal of the Test Environment. It stays at the repository root until Prepare the Installation moves it to `~/fathom-install`.

## Test Cases

Run the test cases in order, in about 20 minutes, straight after [Reading the Plan](acceptance-reading-the-plan-manual-test.md). Start with Prepare the Backups. Check each step whose expected result you see, and write anything else under its notes.

### BACKUP-01: Fathom Is Backed Up

**Account:** Executive, `vera.marlow@fathom.test`, the same as READ-09 in [Reading the Plan](acceptance-reading-the-plan-manual-test.md); the first test case.

**Preconditions:** Prepare the Backups run.

- [ ] `3F4B` In the Terminal, run `~/fathom-install/backup.sh run`, and wait for the next prompt.
  - **Expected:**
    - A line says "Backed up Fathom to" followed by a file whose name ends in `.dump.age`.
    - The last line says "Copied it to" followed by the path of `~/fathom-storage`.
    - No line says "error".
  - **Notes:**

### BACKUP-02: The Backup Passes the Restore Test

**Account:** Executive, `vera.marlow@fathom.test`, the same as BACKUP-01.

**Preconditions:** BACKUP-01 done.

- [ ] `C9B3` Run `~/fathom-key-holder/backup.sh test`, and wait for the next prompt.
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

- [ ] `5BC0` Run Prepare the Installation.
  - **Expected:** The Terminal is in `~/fathom-install`, whose `secrets` folder holds six new files.
  - **Notes:**

- [ ] `E651` Run `docker compose up --detach --no-build --wait postgres`, and wait for the next prompt.
  - **Expected:** The last line names `fathom-postgres-1`, with no line saying "Error".
  - **Notes:**

- [ ] `49CB` Run `cp ~/fathom-key-holder/backup.sh .`.
  - **Expected:** The next prompt shows, with no error.
  - **Notes:**

- [ ] `8F96` Run `~/fathom-key-holder/backup.sh decrypt | ./backup.sh restore`, and wait for the next prompt.
  - **Expected:**
    - The last line says "Restored the backup".
    - No line says "error".
  - **Notes:**

- [ ] `1D7C` Run `docker compose up --detach --no-build --wait`, and wait for the next prompt.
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
