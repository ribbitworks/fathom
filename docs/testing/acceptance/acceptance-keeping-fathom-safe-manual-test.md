---
title: "Manual Test: Acceptance, Keeping Fathom Safe"
category: "How-To"
audience: "Contributors"
applies_to: ["deploy/**", "packages/db/migrations/**", "apps/server/src/**", "apps/web/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/operations/backing-up-fathom.md", "docs/testing/acceptance/acceptance-installing-fathom-manual-test.md", "docs/testing/acceptance/acceptance-reading-the-plan-manual-test.md", "docs/help/working-as-an-administrator.md", "docs/help/access-history.md"]
last_updated: "2026-12-17"
---

# Manual Test: Acceptance, Keeping Fathom Safe

## Scope

Verifies that the Administrator keeps Fathom safe at the end of the run:

- The Administrator finds in the access history each account's first sign-in of the whole run, as [Working as an Administrator](../../help/working-as-an-administrator.md#check-access-history) describes.
- Fathom's database is backed up with age, tested, restored onto a new installation, and found there with its accounts and access history, by following [Backing Up Fathom](../../operations/backing-up-fathom.md).

It is the last acceptance test. Folders on the machine stand in for the key holder's machine and the storage off the host.

## Test Environment

What [Reading the Plan](acceptance-reading-the-plan-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, in a desktop web browser, signed in as the Engineering Director on the **Overview**, with no private change.
- One new terminal.
- [age](https://github.com/FiloSottile/age#installation) and [rclone](https://rclone.org/install/) installed.
- No `~/fathom-key-holder` or `~/fathom-storage` folder.
- A plain text editor.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made this account:

- **Administrator:** `install.administrator@fathom.test`, shown in Fathom as "Fathom Administrator", with the password `fictional install password`

## Common Procedures

This test uses [Start Again](../manual-test-basics.md#start-again) and [Prepare the Installation](acceptance-installing-fathom-manual-test.md#prepare-the-installation). Every command runs in the **Terminal**. This test adds:

### This Test's Values

Use these in place of the document's, in every step that follows it:

| In the document | In this test |
| --- | --- |
| The host, and its `/srv/fathom` | This machine, and `~/fathom-install` |
| The key holder's machine, and its `/srv/fathom` | This machine, and `~/fathom-key-holder` |
| `release=v1.0.0` | `release=` and the release under test |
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

With no `rclone config`, SAFE-02 to SAFE-04 also print lines saying "Config file", a path, then "not found - using defaults". They are expected.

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

Run the test cases in order, in about 25 minutes, straight after [Reading the Plan](acceptance-reading-the-plan-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. Where a step can't be followed as the document says, write under its notes what had to change.

### SAFE-01: The Access History Follows the Whole Run

**Account:** Administrator, `install.administrator@fathom.test`, changed from READ-18 in [Reading the Plan](acceptance-reading-the-plan-manual-test.md); the first test case. The first step signs out the Engineering Director.

**Preconditions:** [Reading the Plan](acceptance-reading-the-plan-manual-test.md) run just before.

- [ ] `BC77` Sign out from the account menu, and sign in as the Administrator, `install.administrator@fathom.test`, with the password `fictional install password`.
  - **Expected:**
    - Fathom opens on the **Overview**, and asks for no new password.
    - The top bar's right end shows "Fathom Administrator".
  - **Notes:**

- [ ] `A067` Select the **Access history** page in the left-hand menu.
  - **Expected:** The **Access history** page opens.
  - **Notes:**

- [ ] `F62B` Type `own password` in the search box at the top of the page.
  - **Expected:**
    - Nine entries are shown, each a name, its email address in brackets, then "changed their own password".
    - Their names read, newest first:
      - `Vera Marlow`
      - `Bram Oakes`
      - `Ada Quill`
      - `Dara Finch`
      - `Odile Brandt`
      - `Priya Lund`
      - `Tomas Reed`
      - `Ines Harrow`
      - "Fathom Administrator"
  - **Notes:**

### SAFE-02: Fathom Is Backed Up

**Account:** Administrator, `install.administrator@fathom.test`, the same as SAFE-01.

**Preconditions:** SAFE-01 done.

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

### SAFE-03: The Backup Passes the Restore Test

**Account:** Administrator, `install.administrator@fathom.test`, the same as SAFE-02.

**Preconditions:** SAFE-02 done.

- [ ] `C9B3` Follow [Testing That Backups Restore](../../operations/backing-up-fathom.md#testing-that-backups-restore) with age, on the key holder's machine, without scheduling it.
  - **Expected:**
    - Tables are listed with their number of rows, among them `features|3` and `users|9`.
    - The last line says "The restore test passed", with today's date in UTC.
  - **Notes:**

### SAFE-04: The Backup Is Restored Onto a New Installation

**Account:** None, changed from SAFE-03: the installation the Administrator is signed in to is removed.

**Preconditions:** SAFE-03 done.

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

### SAFE-05: The Data Is There

**Account:** Administrator, `install.administrator@fathom.test`, changed from SAFE-04.

**Preconditions:** SAFE-04 done.

- [ ] `DD28` Open the web address `https://localhost:10443` in the browser.
  - **Expected:** The **Sign in** page shows.
  - **Notes:**

- [ ] `6A99` Sign in as the Administrator, `install.administrator@fathom.test`, with the password `fictional install password`.
  - **Expected:**
    - Fathom opens with the left-hand menu, and asks for no new password.
    - The top bar's right end shows "Fathom Administrator".
  - **Notes:**

- [ ] `0048` Select the **Accounts** page in the left-hand menu.
  - **Expected:** The table lists nine accounts, each "Active".
  - **Notes:**

- [ ] `FA60` Select the **Access history** page in the left-hand menu.
  - **Expected:**
    - The newest entry reads "Fathom Administrator", then `install.administrator@fathom.test` in brackets, "signed in".
    - The entry under it reads the same.
  - **Notes:**

**Afterwards:** Run Remove the Backups, then [Start Again](../manual-test-basics.md#start-again) to end the run.
