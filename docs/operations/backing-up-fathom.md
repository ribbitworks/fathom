# Fathom: Backing Up Fathom

**Last updated:** 2026-12-17

How to make automated, encrypted backups of Fathom's database, keep them off the host, restore them, and prove each month that they restore. It continues from [Installing Fathom](installing-fathom.md), and [Securing Your Environment](securing-your-environment.md#backups) says what a backup must be.

## Choosing an Option

| Option | Choose it when | Can lose | Who can read the backups |
| --- | --- | --- | --- |
| **age** (recommended) | Nothing below applies | Up to a day | Only the key holder |
| **gpg** | The organization already uses GPG keys | Up to a day | Only the key holder |
| **restic** | Storage is small or slow, as it stores only what changed | Up to a day | The host and the key holder, as one password writes and reads |
| **pgBackRest** | Losing a day isn't acceptable, or the database must go back to a given minute | About 30 minutes, when copied off the host every 15 | The host and the key holder, as one password writes and reads |

`backup.sh`, which comes with each release, runs all four. No option writes an unencrypted backup to disk, and a backup that fails part way is never kept.

## What a Backup Holds

- **The database:** every account, record and history, every file in a Files column, and the list of migrations applied.
- **Its size:** files can make it up to `FATHOM_FILE_STORAGE_GB` larger, 5 GB unless set, so size the storage for that.
- **Removed files:** a file removed from Fathom stays in the backups made before, for as long as they are kept, up to 8 weeks.
- **Not the rest:** the secrets folder, the certificate and `.env`, whose master copies are kept elsewhere, as [Securing Your Environment](securing-your-environment.md#certificates-and-secrets) sets out.

## Who Holds the Key

- **The key holder:** someone who doesn't run the host. They keep the private key, or a copy of the password, in a password manager or secret store.
- **The key holder's machine:** with age or gpg, backups are decrypted and tested here, never on the host. It needs an encrypted disk, Docker Engine, and the option's own tools.
- **What the public key allows:** with age or gpg, anyone who has it can make a backup that decrypts, so restore only from storage you trust.
- **Losing the key:** without it, no backup can be read. Keep a second copy somewhere else.

## Prerequisites

- Fathom installed as [Installing Fathom](installing-fathom.md) describes, in `/srv/fathom`. If it's in another folder, put its path in place of `/srv/fathom` in these commands and in `backup.env`.
- [rclone](https://rclone.org/install/) 1.63 or later, as earlier ones can keep half a file on another server, on the host, for age, gpg and pgBackRest, and on the key holder's machine for age and gpg.
- For age, [age](https://github.com/FiloSottile/age#installation) on both machines, the host's no older than the key holder's, as an older one may not work with the key. For gpg, GnuPG 2.2 or later on both.
- For restic, [restic](https://restic.readthedocs.io/en/stable/020_installation.html) 0.17 or later, as earlier ones can keep a failed backup.
- Storage off the host: another server, or S3-style storage.

## Getting the Script

On the host, as the account that runs Fathom:

1. Go into Fathom's folder, and download the script and its settings from the release the host runs:

   ```sh
   cd /srv/fathom
   release=v1.0.0
   curl --fail --location --output backup.sh "https://raw.githubusercontent.com/ribbitworks/fathom/$release/deploy/backup.sh"
   curl --fail --location --output backup.env "https://raw.githubusercontent.com/ribbitworks/fathom/$release/deploy/backup.env.example"
   chmod 700 backup.sh
   chmod 600 backup.env
   ```

1. In `backup.env`, change only the end of `FATHOM_POSTGRES_IMAGE`, after the last colon, to the same release without its `v`, such as `FATHOM_POSTGRES_IMAGE=ghcr.io/ribbitworks/fathom-postgres:1.0.0`.

When you update Fathom, download only `backup.sh` again, with the first `curl` command and the new release, and set `FATHOM_POSTGRES_IMAGE` to match. Do both on the key holder's machine too.

## Storing Backups Off the Host

For age, gpg and pgBackRest:

1. Run `rclone config` to add the storage, naming it `offsite`.
1. Set `FATHOM_BACKUP_REMOTE` in `backup.env` to that name and a folder, such as `offsite:fathom-backups`.

Protect what is stored there from the host too, so that someone who takes over the host can't destroy the backups:

- **age and gpg:** give the host's credentials permission to list, read and add files, not to delete them. On another server, over SFTP, they must also rename files. Where adding a file can also replace one, as on S3, turn on the storage's versions too.
- **restic and pgBackRest:** both must delete what they no longer keep, so turn on the storage's versions or snapshots. pgBackRest's copy moves what it removes into `pgbackrest-removed`: have the storage delete from there after 60 days.

## Setting Up age

1. On the key holder's machine, make the key pair. The private key stays in this file:

   ```sh
   (umask 077 && age-keygen -o fathom-backup-key.txt)
   ```

1. There, save the public key, which starts `age1`, as a file. It can be about 2,000 characters long, so never copy it by hand:

   ```sh
   age-keygen -y -o backup-public-key.txt fathom-backup-key.txt
   ```

1. Copy only that file to `/srv/fathom/backup-public-key.txt` on the host.
1. In `backup.env`, set `FATHOM_BACKUP_METHOD=age`.
1. [Make the first backup](#making-the-first-backup).

## Setting Up gpg

1. On the key holder's machine, export the public key of the organization's backup key pair:

   ```sh
   gpg --export backups@example.test >backup-public-key.gpg
   ```

1. Copy that file to `/srv/fathom/backup-public-key.gpg` on the host.
1. In `backup.env`, set `FATHOM_BACKUP_METHOD=gpg` and `FATHOM_BACKUP_PUBLIC_KEY=/srv/fathom/backup-public-key.gpg`.
1. [Make the first backup](#making-the-first-backup).

## Setting Up restic

1. Make the password, and give the key holder a copy of it, and of `backup.env` once it's set:

   ```sh
   openssl rand -hex 32 >/srv/fathom/secrets/restic_password
   ```

1. In `backup.env`, set `FATHOM_BACKUP_METHOD=restic`, and `RESTIC_REPOSITORY` to the storage. Add any credentials the storage needs, as restic's documentation names them.
1. Make the repository:

   ```sh
   (set -a && . ./backup.env && restic init)
   ```

1. [Make the first backup](#making-the-first-backup).

## Setting Up pgBackRest

pgBackRest copies the database's files, then every change as it's made. It runs inside the database's container, from a folder on the host, so Fathom's image stays as released.

> **Not part of the release:** pgBackRest comes from Alpine Linux, not from Fathom's scanned images, and it reads the database's superuser password. Choose it only if your organization accepts that.

1. Make its folders. The database runs as user 70, which owns the repository:

   ```sh
   cd /srv/fathom
   mkdir -p pgbackrest/tools pgbackrest/repo
   sudo chown 70 pgbackrest/repo
   sudo chmod 2750 pgbackrest/repo
   ```

1. Install pgBackRest 2.59.3 or later into its folder, with the libraries it needs. Earlier releases could encrypt weakly:

   ```sh
   docker run --rm --platform linux/amd64 --volume /srv/fathom/pgbackrest/tools:/out alpine:edge@sha256:2dea97a48e36f00d50cb2bb9dda99384da355affd1e2041e85dcf20321d9cc83 \
     apk add --root /out --initdb --no-cache --no-scripts --keys-dir /etc/apk/keys \
     --repositories-file /etc/apk/repositories 'pgbackrest>=2.59.3'
   cat >pgbackrest/tools/run <<'RUN'
   #!/bin/sh
   tools=/opt/pgbackrest
   exec "$tools/lib/ld-musl-x86_64.so.1" --argv0 "$tools/run" \
     --library-path "$tools/lib:$tools/usr/lib" "$tools/usr/bin/pgbackrest" "$@"
   RUN
   chmod 755 pgbackrest/tools/run
   ```

1. Make its settings, with a random password, and give the key holder a copy of the file:

   ```sh
   cat >pgbackrest/pgbackrest.conf <<CONF
   [global]
   lock-path=/tmp/pgbackrest
   log-level-file=off
   repo1-path=/var/lib/pgbackrest
   repo1-cipher-type=aes-256-cbc
   repo1-cipher-pass=$(openssl rand -hex 32)
   repo1-retention-full=8
   repo1-retention-diff=14
   repo1-symlink=n
   start-fast=y

   [fathom]
   pg1-path=/var/lib/postgresql/19/docker
   pg1-socket-path=/var/run/postgresql
   CONF
   chmod 644 pgbackrest/pgbackrest.conf
   ```

1. Save this as `/srv/fathom/compose.override.yaml`, which Docker Compose reads beside `compose.yaml`:

   ```yaml
   services:
     postgres:
       command:
         - postgres
         - -c
         - archive_mode=on
         - -c
         - archive_command=/opt/pgbackrest/run --stanza=fathom archive-push %p
         - -c
         - archive_timeout=15min
       volumes:
         - ./pgbackrest/tools:/opt/pgbackrest:ro
         - ./pgbackrest/pgbackrest.conf:/etc/pgbackrest/pgbackrest.conf:ro
         - ./pgbackrest/repo:/var/lib/pgbackrest
   ```

1. Restart Fathom with those settings, and make the repository:

   ```sh
   docker compose up --detach --no-build --wait
   docker compose exec postgres sh -c 'PGPASSWORD="$(cat /run/secrets/postgres_superuser_password)"; export PGPASSWORD; /opt/pgbackrest/run --stanza=fathom stanza-create'
   ```

1. In `backup.env`, set `FATHOM_BACKUP_METHOD=pgbackrest`.
1. [Make the first backup](#making-the-first-backup).

Changes reach the storage with each night's backup. To lose no more than about 30 minutes if the host is lost, also schedule `backup.sh copy` every 15 minutes, as [Scheduling](#scheduling) shows. After rebuilding a host, restore before you schedule anything.

To update pgBackRest, run `sudo rm -rf pgbackrest/tools && mkdir pgbackrest/tools`, install it again as in step 2, and recreate the database's container with `docker compose up --detach --no-build --wait --force-recreate postgres`.

## Making the First Backup

Run `/srv/fathom/backup.sh run`. It prints "Backed up Fathom", and where the backup is.

It signs in to the database inside its container, with a password it reads there from the secrets folder:

| Option | Database account | Why |
| --- | --- | --- |
| age, gpg and restic | `fathom_migrator` | It owns all of Fathom's tables. `fathom_app` can't read the list of migrations, which a restored Fathom needs |
| pgBackRest | `postgres` | Only it may start a backup of the database's files. It can't sign in over the network |

## Scheduling

Each night, the host backs up. Each month, a test restores the newest backup, on the key holder's machine with age or gpg, and on the host with restic or pgBackRest.

### With systemd

1. Save this as `/etc/systemd/system/fathom-backup@.service`, with the account that runs Fathom as `User` (on the key holder's machine, the account that holds the key), and the address that gets the results. It needs a `mail` command that can send:

   ```ini
   [Unit]
   Description=Fathom backup: %i
   Wants=network-online.target
   After=network-online.target docker.service

   [Service]
   Type=oneshot
   User=fathom
   ExecStart=/srv/fathom/backup.sh %i
   ExecStopPost=/bin/sh -c '[ "%i $$SERVICE_RESULT" = "copy success" ] || echo "See journalctl --unit %n" | mail -s "Fathom backup, %i: $$SERVICE_RESULT" operations@example.test'
   ```

1. Save this as `/etc/systemd/system/fathom-backup@run.timer`:

   ```ini
   [Unit]
   Description=Back up Fathom each night

   [Timer]
   OnCalendar=*-*-* 02:15
   Persistent=true

   [Install]
   WantedBy=timers.target
   ```

1. On the machine that runs the monthly test, save this as `/etc/systemd/system/fathom-backup@test.timer`, with the same service file:

   ```ini
   [Unit]
   Description=Test that Fathom's newest backup restores each month

   [Timer]
   OnCalendar=*-*-01 04:15
   Persistent=true

   [Install]
   WantedBy=timers.target
   ```

1. With pgBackRest, also save this as `/etc/systemd/system/fathom-backup@copy.timer` on the host. Only its failures are emailed:

   ```ini
   [Unit]
   Description=Copy Fathom's latest changes off the host

   [Timer]
   OnCalendar=*:05,20,35,50

   [Install]
   WantedBy=timers.target
   ```

1. Start each machine's timers, such as on the host:

   ```sh
   sudo systemctl daemon-reload
   sudo systemctl enable --now fathom-backup@run.timer
   ```

Each result is emailed, "success" or the kind of failure. A missing email is a failure too.

### With cron

Run `crontab -e` as the account that runs Fathom, and add the lines for that machine. Cron emails what each prints:

```text
MAILTO=operations@example.test
PATH=/usr/local/bin:/usr/bin:/bin
15 2 * * * /srv/fathom/backup.sh run
15 4 1 * * /srv/fathom/backup.sh test
```

With pgBackRest, also add this on the host. It emails only failures:

```text
5,20,35,50 * * * * /srv/fathom/backup.sh copy
```

## How Long Backups Are Kept

Each option keeps 14 daily and 8 weekly backups:

| Option | On the host | Off the host | Set in |
| --- | --- | --- | --- |
| age and gpg | `backup.sh` removes older ones after each good backup | The storage's own rules: delete from `daily` after 15 days, and from `weekly` after 60 | `backup.env`, and the storage |
| restic | None are kept | `backup.sh` removes older ones after each good backup | `backup.env` |
| pgBackRest | It removes older ones after each good backup | The same, as the copy follows the host's | `pgbackrest.conf` |

Where the storage has no such rules, schedule a command on it that deletes the old files, such as `find /backups/fathom/daily -name 'fathom-*' -mtime +15 -delete`.

## Testing That Backups Restore

`backup.sh test` loads the newest backup into a throwaway database, held in memory with no network, then removes it. The test fails unless:

- The newest backup is at most 2 days old, and loads without an error.
- It holds accounts and access history.
- Its access history and change history are no shorter than at the last test, since both can only grow.

It prints how many rows each table has, then "The restore test passed". The machine needs enough free memory to hold the database, its files included, which once files fill their room is more than `FATHOM_FILE_STORAGE_GB`.

With age or gpg, set up the key holder's machine once, as the host holds only the public key:

1. Make the folder, and download the script and settings into it as [Getting the Script](#getting-the-script) sets out:

   ```sh
   sudo install -d -m 700 -o "$USER" /srv/fathom
   ```

1. Run `rclone config` to add the same storage, named `offsite`, with credentials that can only read.
1. In `backup.env`, set `FATHOM_BACKUP_METHOD` and `FATHOM_BACKUP_REMOTE` as on the host. With age, also set `FATHOM_BACKUP_PRIVATE_KEY` to the private key's file. With gpg, the private key is in this account's keyring, and must open without someone typing its password.
1. Run `/srv/fathom/backup.sh test`, then schedule it as above.

## Restoring

Restore onto a new installation of the same release the backup came from, or a later one. An earlier release refuses to start on it. With pgBackRest, a later release must have the same major version of PostgreSQL.

### From age, gpg or restic

1. Follow [Installing Fathom](installing-fathom.md#steps) as far as pulling the images, and stop there. The secrets can be new.
1. Start only the database:

   ```sh
   docker compose up --detach --no-build --wait postgres
   ```

1. Download `backup.sh` as [Getting the Script](#getting-the-script) sets out.
1. Restore the newest backup. It travels decrypted only inside the encrypted connection, and is never saved:
   - With age or gpg, the key holder sends it from their machine. First, on the host, add their SSH public key to `~/.ssh/authorized_keys`, limited to this one command, and remove it afterwards:

     ```text
     restrict,command="/srv/fathom/backup.sh restore" ssh-ed25519 AAAA... key-holder
     ```

     Then, on the key holder's machine:

     ```sh
     /srv/fathom/backup.sh decrypt | ssh fathom@fathom.example.internal
     ```

   - With restic, on the host, with `backup.env` and the password's file put back from the key holder's copies:

     ```sh
     /srv/fathom/backup.sh decrypt | /srv/fathom/backup.sh restore
     ```

   To restore an earlier one, name it after `decrypt`: its path in the storage, such as `weekly/fathom-2026-W48.dump.age`, or restic's snapshot ID.

1. Check that the last line says "Restored the backup", with no error above it. After an error alone, nothing was restored, so run the command again. If both show, run `docker compose down --volumes` and start again from step 2.
1. Start Fathom:

   ```sh
   docker compose up --detach --no-build --wait
   ```

1. On a new host, [set backups up again](#setting-backups-up-again), as it makes none until then.

Accounts, roles and passwords are as they were at the backup, so there is no first Administrator to create. Check the accounts: deactivate again anyone who has left since.

### From pgBackRest

This brings back the whole database server, its accounts' passwords among them, so it needs the database passwords in place at the moment restored, as [Changing Passwords and Secrets](securing-your-environment.md#changing-passwords-and-secrets) sets out.

1. Follow [Installing Fathom](installing-fathom.md#steps) as far as pulling the images, with the old database passwords in the secrets folder.
1. Set up pgBackRest's folders, tools and `compose.override.yaml` as [Setting Up pgBackRest](#setting-up-pgbackrest) describes, with the key holder's copy of `pgbackrest.conf`. Don't start Fathom.
1. Copy the repository back:

   ```sh
   sudo chown "$USER" pgbackrest/repo
   rclone copy offsite:fathom-backups/pgbackrest pgbackrest/repo
   sudo chown -R 70 pgbackrest/repo
   sudo find pgbackrest/repo -type d -exec chmod g+rxs {} +
   ```

1. Restore the newest state:

   ```sh
   docker compose run --rm --no-deps postgres sh -c 'mkdir -p "$PGDATA" && chmod 700 "$PGDATA" && /opt/pgbackrest/run --stanza=fathom restore'
   ```

   To go back to a given moment instead, one before the newest change, add `--type=time --target="2026-12-02 14:30:00-08" --target-action=promote` after `restore`.

1. Start Fathom with `docker compose up --detach --no-build --wait`.
1. On a new host, [set backups up again](#setting-backups-up-again), as it makes none until then.

### Setting Backups Up Again

A restore brings back Fathom's data, not its backups' settings or schedule. On the new host:

1. Install the option's tools, as [Prerequisites](#prerequisites) lists.
1. Follow [Getting the Script](#getting-the-script), skipping the download of any file already there, such as a `backup.env` put back from the key holder's copy.
1. Except with restic, follow [Storing Backups Off the Host](#storing-backups-off-the-host), with the same storage as before.
1. Set the option's settings in `backup.env` again, as its Setting Up section above says. With age or gpg, make no new key pair: copy the same public key from the key holder's machine, so the key they hold opens every backup, old and new.
1. Run `/srv/fathom/backup.sh run`. It worked if it prints "Backed up Fathom", with no error, and the storage lists a backup from today.
1. [Schedule the backups](#scheduling) again.
1. Where the monthly test runs, run `/srv/fathom/backup.sh test`. If an earlier backup was restored, delete `restore-test.counts` there first, since the histories are now shorter. Backups work again once it ends with "The restore test passed", giving today's date in UTC.

### Over an Installation That Still Runs

To bring back an earlier state on the same host:

1. Run `backup.sh run`, then `backup.sh test` where you run the monthly test. Go on only if the test passes.

   With restic, if the backup to bring back was made today, run only the test: `backup.sh run` keeps only each day's newest backup, so it would delete that one.

1. Find the backup to bring back: `rclone lsf offsite:fathom-backups/daily`, `restic snapshots`, or a moment for pgBackRest.
1. Delete the current database with `docker compose down --volumes`, keeping the folder and its secrets.
1. Restore as above, naming that backup or moment, and skipping what is still there: the installation and, with pgBackRest, its setup and the repository.
1. Where the monthly test runs, delete `restore-test.counts`, since the histories are now shorter.

## Verification

- `backup.sh run` ends by saying where the backup went, and the storage lists it.
- `backup.sh test` ends with "The restore test passed".
- After a restore, people sign in with the passwords they had, and find their data.
