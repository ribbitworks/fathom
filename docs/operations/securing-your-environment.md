# Fathom: Securing Your Environment

**Last updated:** 2026-12-17

What Fathom can't secure for itself, and recommendations for securing it. The [Security Plan](../security/security-plan.md) covers what it does; everything below is up to whoever runs it. Settings named here are in `deploy/compose.env.example`, and [Installing Fathom](installing-fathom.md) sets out the installation itself.

## The Machine

- **Encrypt the disk:** Fathom's database isn't encrypted at rest, as [ADR 0012](../adr/0012-encryption-at-rest.md) sets out. Use full-disk encryption, or an encrypted volume, for the disk that holds Docker's volumes.
- **Limit administrators:** Anyone with administrator access to the machine, or who can run Docker on it, can read Fathom's database and secrets. Give that access only to the people who run Fathom, and keep other applications off the machine where possible.
- **Keep it patched:** Update the operating system, any virtualization layer, and the container runtime.

## The Network

- **Publish one port:** Only the proxy publishes a port, on `FATHOM_BIND_ADDRESS` and `FATHOM_HTTPS_PORT`. Bind it to the address users reach, and use a firewall to limit who can reach it.
- **Keep the database private:** Never publish the database's port.
- **Block outbound traffic:** The application and database containers have no route out. Where the container runtime allows it, block the proxy's outbound traffic too.

## Certificates and Secrets

- **Use a trusted certificate:** Set `FATHOM_TLS_CERT` and `FATHOM_TLS_KEY` to a certificate whose name matches `FATHOM_PUBLIC_URL`, and renew it before it expires, as [Renewing the Certificate](#renewing-the-certificate) sets out.
- **Generate the secrets:** Fill `FATHOM_SECRETS_DIR` with random passwords for the database's three accounts and a session secret of at least 32 random characters, one file each. Never reuse the development secrets.
- **Protect the folder:** The files must be readable by all (mode 644), so keep them in a folder only the account that runs Fathom can open, with the certificate's private key.
- **Keep master copies elsewhere:** Store each secret in a password manager or secret store.
- **Change them when needed:** After a suspected leak, when someone who knew them leaves, or as a routine, as [Changing Passwords and Secrets](#changing-passwords-and-secrets) sets out.

## Renewing the Certificate

Fathom reads its certificate only when it starts, so a renewed one needs a restart. Run every step in `/srv/fathom`; on Windows, in Ubuntu.

1. Get the renewed certificate for the same name, with any intermediate certificates, and its private key. To see when the current one expires:

   ```sh
   openssl x509 -noout -enddate -in secrets/fathom_tls_cert.pem
   ```

1. Keep a copy of the old certificate and key in the secrets folder, then copy the new ones over them, as `secrets/fathom_tls_cert.pem` and `secrets/fathom_tls_key.pem`.
1. Make both readable by the containers:

   ```sh
   chmod 644 secrets/*
   ```

1. Restart the application. Fathom stops for a few seconds, and everyone stays signed in. `docker compose up` isn't enough, since it doesn't notice a changed file:

   ```sh
   docker compose restart app
   ```

1. Check that Fathom now gives the new expiry date. Put its name in both places, such as `localhost` on Windows, and its port in place of `443` if it differs:

   ```sh
   openssl s_client -connect fathom.example.com:443 -servername fathom.example.com </dev/null 2>/dev/null | openssl x509 -noout -enddate
   ```

1. Delete the copies of the old certificate and key.

If Fathom doesn't come back, put the old certificate and key back and restart the application again. `docker compose logs app` shows why: "The HTTPS certificate or private key is not valid" means a file is damaged or the two don't belong together.

## Changing Passwords and Secrets

The database's passwords are set when its data is first created, so a new password goes into PostgreSQL first and then into its file. Run every step in `/srv/fathom`, with Fathom running; on Windows, in Ubuntu, as [Running Fathom for Yourself on Windows](running-fathom-on-windows.md) installs it.

### A Database Password

The steps change `fathom_app`'s password, in the file `fathom_app_password`. For the others, use `fathom_migrator` and `fathom_migrator_password`, or `postgres` and `postgres_superuser_password`. Run steps 2 to 4 one straight after the other: until step 4, Fathom can't open new connections with that account.

1. Make the new password, in a file beside the old one. Use `openssl` as shown: a quote in a password would break the next step.

   ```sh
   openssl rand -hex 32 >secrets/fathom_app_password.new
   ```

1. Set it in PostgreSQL, signing in as the superuser with its current password. The new password goes in on standard input, so it shows on no command line, and in no log with the settings Fathom ships:

   ```sh
   {
     printf 'SET log_min_error_statement = panic;\n'
     printf "ALTER ROLE fathom_app PASSWORD '%s';\n" "$(cat secrets/fathom_app_password.new)"
   } | docker compose exec -T postgres sh -c 'PGPASSWORD="$(cat /run/secrets/postgres_superuser_password)" exec psql --no-psqlrc --quiet --set ON_ERROR_STOP=1 --username postgres --dbname fathom'
   ```

   It prints nothing when it works. If it prints an error, nothing changed: delete the new file and stop.

1. Write the new password over the old file, which keeps the file the containers read:

   ```sh
   cat secrets/fathom_app_password.new >secrets/fathom_app_password
   ```

1. For `fathom_app`, restart the application with `docker compose restart app`. The others need no restart, as migrations and backups read their password each time they run.
1. Check the account signs in with its new password:
   - `fathom_app`: sign in to Fathom.
   - `fathom_migrator`: run `docker compose start migrate`, then `docker compose logs --tail 1 migrate`, which shows "Migrations applied".
   - `postgres`: run the command below, which prints 1.

     ```sh
     docker compose exec -T postgres sh -c 'PGPASSWORD="$(cat /run/secrets/postgres_superuser_password)" exec psql --no-psqlrc --tuples-only --username postgres --dbname fathom --command "SELECT 1"'
     ```

1. Store the new password as the master copy, then delete the new file with `rm secrets/fathom_app_password.new`.

If a step after step 2 fails, the database already holds the new password, which is still in the new file: finish steps 3 to 6 with it.

You're done when the check passes and, where backups are set up, `/srv/fathom/backup.sh run` makes a backup.

**With pgBackRest:** a restore brings back every account's password, `postgres` among them, as it was at the moment restored. Keep the old passwords while a backup from before the change is kept, and put them in the secrets folder to restore to a moment before it, as [Restoring From pgBackRest](backing-up-fathom.md#from-pgbackrest) sets out.

### The Session Secret

A new session secret signs everyone out; each person signs in again with their own password.

1. Make the new secret, write it over the old one, and restart the application:

   ```sh
   openssl rand -hex 32 >secrets/fathom_auth_secret.new
   cat secrets/fathom_auth_secret.new >secrets/fathom_auth_secret
   docker compose restart app
   ```

1. Store the new secret as the master copy, then delete the new file with `rm secrets/fathom_auth_secret.new`.

You're done when Fathom shows the **Sign in** page, and signing in works.

## Backups

- **Make them:** Fathom doesn't make backups by itself. Back up the database every night, as [Backing Up Fathom](backing-up-fathom.md) sets out.
- **Encrypt them:** Encrypt every backup, and keep its key apart from the people who run the backups.
- **Test them:** Restore a backup each month, to know it works, as [Backing Up Fathom](backing-up-fathom.md#testing-that-backups-restore) automates.

## Accounts

- **The first administrator:** Once Fathom is running, create the Fathom Administrator account as [Installing Fathom](installing-fathom.md#steps) sets out. It prints a password once, which must be changed at first sign-in. Then give the Administrator role to a named person, and stop using that shared account. If no account holds the Administrator role, the same command restores access, making the account even when another account already has its name; rename one of them once signed in.
- **Roles:** Give each account only the roles its user needs. Anyone who manages accounts can give themselves any role.
- **Separate duties:** Running Fathom, such as backups and updates, needs no Fathom account, so those who run it need no role that sees people's data.
- **The access history:** Review it for changes marked worth checking, such as accounts created and roles changed.
- **People who leave:** Deactivate their accounts.

## On Windows 11 With WSL2

Windows 11 with WSL2 runs Fathom inside a Linux distro in a virtual machine, as [Architecture](../design/architecture.md#on-windows-11-with-wsl2) shows. Everything above applies inside the distro.

These steps cover Windows around it, as PowerShell commands, since Fathom has no Windows scripts. Run each as the Windows user that will own the distro. Only turning WSL on, the firewall rule, the startup task and disk encryption need an administrator, as [Which Account Runs Each Step](running-fathom-on-windows.md#which-account-runs-each-step) sets out.

On Windows Server, run Fathom in a Linux virtual machine instead, and secure it as any Linux host.

To run Fathom for yourself on your own PC, follow [Running Fathom for Yourself on Windows](running-fathom-on-windows.md), which gives each step in full.

- **Install:** on Windows 11 22H2 or later, turn WSL on as administrator with `wsl --install --no-distribution`, and restart. Then install the distro as its owner, with `wsl --install -d Ubuntu`.
- **Use Docker Engine:** install it inside the distro, following Docker's instructions for it, never Docker Desktop.
- **Use mirrored networking:** set `networkingMode=mirrored` under `[wsl2]` in the `.wslconfig` file of the Windows user that owns the distro. The distro then shares Windows' addresses, so each user's own address reaches Fathom. Set `FATHOM_BIND_ADDRESS` to the address users reach.
- **Allow only Fathom's port:** through the Hyper-V firewall, only from the users' network, never all inbound connections: `New-NetFirewallHyperVRule -Name "Fathom" -DisplayName "Fathom" -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalPorts <port> -RemoteAddresses <users' network>`.
- **Keep it running:** WSL2 shuts a distro down when it has been idle for 15 seconds, and starts none when Windows starts.
  - In the same `.wslconfig` file, set `instanceIdleTimeout=-1` under `[general]`, so it keeps running.
  - Start it when Windows starts, with a Task Scheduler task at startup that runs `wsl.exe -d <distro> --exec /bin/true` as that user, even when they aren't signed in.
  - After a restart, check that Fathom answers.
- **Limit who can open the distro:** anyone who can sign in as the Windows user that owns it can open it as root with `wsl`, and Windows administrators can mount its virtual disk. Either can read Fathom's data and secrets, so give that access only to the people who run Fathom.
- **Encrypt the distro's disk:** its virtual disk, holding the database and secrets, is a file under `%LocalAppData%\wsl` by default. Turn on BitLocker for that drive, or Device Encryption on Windows 11 Home.
- **Keep it patched:** update Windows, WSL itself with `wsl --update`, and the distro's packages.

## Updates

- **Run the latest release:** Each release's images are scanned before they're published, and a server runs only those, never images built on it, unless you choose [pgBackRest](backing-up-fathom.md#setting-up-pgbackrest) for backups. Update to each new release as it comes out, as [Installing Fathom § Updating](installing-fathom.md#updating) sets out.

## What Leaves Fathom

- **Exports:** A file exported from Fathom leaves its protection. The browser has an export of Personal or Confidential data recorded, with who exported it and which columns (for a private page, only how many), but a changed browser or a script can skip that.
- **Files:** A file downloaded from a Files column leaves Fathom's protection too. Fathom doesn't scan uploads for malware, so treat a downloaded file as you would one sent by email, and keep your computers' malware protection up to date.
- **Logs:** Fathom's logs hold each request's network address. Keep them only as long as needed: Docker keeps about 100 MB for each container unless [set otherwise](installing-fathom.md#stopping-and-updating), and anything that copies them elsewhere keeps them longer.
  - **Fewer addresses:** setting `FATHOM_LOG_LEVEL` to `warn` keeps addresses out of the logs, but leaves no record of requests to investigate.
  - **Sending logs elsewhere:** Fathom's Compose file has Docker write each container's logs to files on the host, whatever the host's own default. To send them elsewhere, such as to the system journal, add a Compose override file that sets each service's `logging`.
- **Links:** A page's address holds what was searched for, so it stays in browser history and in any link that is shared.
