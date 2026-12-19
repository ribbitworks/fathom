# Fathom: Installing Fathom

**Last updated:** 2026-12-19

How to install Fathom on a host, through to the first Administrator's sign-in, from a release's published images, and how to choose and change its address. The host builds nothing: it runs the images the release scanned and published. [Supported Platforms](supported-platforms.md) says which hosts Fathom runs on, and [Securing Your Environment](securing-your-environment.md) what whoever runs it must secure.

To run Fathom for yourself on your own Windows PC, follow [Running Fathom for Yourself on Windows](running-fathom-on-windows.md), which links back here for each step.

## Prerequisites

- A host [Supported Platforms](supported-platforms.md#server-platforms) lists, with Docker Engine and Docker Compose, `curl` and `openssl`, that can reach `ghcr.io` and `raw.githubusercontent.com` over HTTPS.
- An account on the host to run Fathom, one that can run Docker. Run every step below as that account.
- An address for Fathom, as [Choosing Fathom's Address](#choosing-fathoms-address) sets out, whose name already points at the host in DNS.
- An HTTPS certificate for that name, with any intermediate certificates, and its private key, as [Securing Your Environment](securing-your-environment.md#certificates-and-secrets) sets out.
- The email address of the person who will first sign in as Administrator.
- The release to install, such as `v1.0.0`, from [Fathom's releases](https://github.com/ribbitworks/fathom/releases).

## Choosing Fathom's Address

Users type one address to reach Fathom, such as `https://fathom.example.com`, and `FATHOM_PUBLIC_URL` holds it.

- **HTTPS only:** the address begins with `https://`. Fathom doesn't start with any other.
- **A name of its own:** Fathom can't share a name by taking a path, such as `https://example.com/fathom`. It starts only with an address that holds `https://`, a name and a port, with no path (a closing `/` aside), query or user name.
- **Nothing on plain HTTP beside it:** Fathom tells browsers to use only HTTPS for its name and every name under it, so anything there on plain HTTP would stop opening.
- **One name throughout:** DNS, the certificate and `FATHOM_PUBLIC_URL` all give the same name. Fathom refuses sign-ins from any other address, saying which address to open, and its log names `FATHOM_PUBLIC_URL`.
- **The port:** 443 needs no mention in the address. Any other goes in both `FATHOM_HTTPS_PORT` and `FATHOM_PUBLIC_URL`, such as `8443` and `https://fathom.example.com:8443`.

To choose another address later, see [Changing Fathom's Address](#changing-fathoms-address).

## Steps

The host holds only the release's two settings files, and its backup script once [backups are set up](backing-up-fathom.md), never Fathom's source, so it can't build an image: it runs only the release's published images, unless you choose [pgBackRest](backing-up-fathom.md#setting-up-pgbackrest) for backups.

These steps install Fathom in `/srv/fathom`. To use another folder, put its path in place of `/srv/fathom` in the commands and in `.env`.

1. Make a folder for Fathom, and one in it for the secrets, that only this account can open. Making a folder under `/srv` needs `sudo`, so give it to this account as it is made:

   ```sh
   sudo install -d -m 700 -o "$USER" /srv/fathom /srv/fathom/secrets
   ```

1. Go into the folder, and run every later step there:

   ```sh
   cd /srv/fathom
   ```

1. Download the release's Compose file, and its settings as `.env`, naming the release:

   ```sh
   release=v1.0.0
   curl --fail --location --output compose.yaml "https://raw.githubusercontent.com/ribbitworks/fathom/$release/deploy/compose.yaml"
   curl --fail --location --output .env "https://raw.githubusercontent.com/ribbitworks/fathom/$release/deploy/compose.env.example"
   ```

1. Fill the secrets folder with a random password for each of the database's three accounts and a session secret:

   ```sh
   for name in postgres_superuser_password fathom_migrator_password fathom_app_password fathom_auth_secret; do
     openssl rand -hex 32 >"secrets/$name"
   done
   ```

1. Copy the certificate and its private key into the secrets folder, as `fathom_tls_cert.pem` and `fathom_tls_key.pem`.
1. Make every file in the secrets folder readable by all, as the containers read them as their own users; the folders keep them private:

   ```sh
   chmod 644 secrets/*
   ```

1. Set each setting in `.env`, as its comments describe:
   - `FATHOM_BIND_ADDRESS` and `FATHOM_HTTPS_PORT`: the address and port users reach.
   - `FATHOM_PUBLIC_URL`: the address users type, as [Choosing Fathom's Address](#choosing-fathoms-address) sets out.
   - `FATHOM_SECRETS_DIR`, `FATHOM_TLS_CERT` and `FATHOM_TLS_KEY`: the folder and files above.
   - `FATHOM_REGISTRY` and `FATHOM_IMAGE_TAG`: where the release's images are published, `ghcr.io/ribbitworks`, and the release downloaded above, without its `v`, such as `1.0.0`.
   - `FATHOM_FILE_STORAGE_GB`: the room, in gigabytes, that every file in a Files column shares, 5 unless set. Each backup grows with it.
1. Pull the release's images:

   ```sh
   docker compose pull
   ```

   If it says "manifest unknown" or "denied", check `FATHOM_IMAGE_TAG` has no `v`, and that the release is published. Never build the images on the host instead.

1. Start Fathom, building nothing, and wait until it's ready:

   ```sh
   docker compose up --detach --no-build --wait
   ```

1. Check that it's running with `docker compose ps`: `proxy`, `app` and `postgres` are listed as up and healthy, and only `proxy` publishes a port on the host, on `FATHOM_BIND_ADDRESS` and `FATHOM_HTTPS_PORT`.
1. Create the first Administrator, named Fathom Administrator, with the email address of the person who will sign in:

   ```sh
   docker compose run --rm --no-deps app apps/server/src/create-administrator.ts --email <address>
   ```

   It prints the account's password once. Running it again changes nothing once an account holds the Administrator role.

1. Give that password to the person whose address it is, to sign in at `FATHOM_PUBLIC_URL`. Fathom asks them for a new password before anything else.

## Verification

- The address in `FATHOM_PUBLIC_URL` opens the **Sign in** page, with no warning about the certificate.
- The Administrator signs in, changes the password, and Fathom opens on the **Overview**, listing the Administrator's jobs.

## Stopping and Updating

- **Stopping:** `docker compose down` stops Fathom and keeps its data in the `fathom_postgres-data` volume. `docker compose up --detach --no-build --wait` starts it again.
- **Logs:** `docker compose logs app` shows the application's log, which records each request. Docker keeps a few files of each container's log and deletes the oldest; `FATHOM_LOG_LEVEL`, `FATHOM_LOG_MAX_SIZE` and `FATHOM_LOG_MAX_FILES` in `.env` set how much, as their comments describe.
  - **Changing them:** run `docker compose up --detach --no-build --wait` again, which recreates the containers changed and deletes their logs.
- **Updating:** back up Fathom, then move it to the new release, as [Updating](#updating) sets out.
- **Room for files:** once files take more than 80% of `FATHOM_FILE_STORAGE_GB`, the log warns once a day, unless `FATHOM_LOG_LEVEL` is `error`, giving only the room used and left. To see what uses it, by table and by person, in amounts only, run:

  ```sh
  docker compose run --rm --no-deps app apps/server/src/file-space.ts
  ```

  A private page's files count as one line, "Private pages", and are left out of each person's total. Raise the setting in `.env` and start Fathom again to give files more room.
- **Changing passwords and secrets:** change a database password or the session secret as [Securing Your Environment](securing-your-environment.md#changing-passwords-and-secrets) sets out. Never replace a database password's file alone: the database keeps the old password, so Fathom or its backups would fail.
- **After installing:** secure the host, the network, backups and accounts as [Securing Your Environment](securing-your-environment.md) sets out, starting with giving the Administrator role to a named person. Set up [encrypted backups](backing-up-fathom.md) before real data goes in.

### Updating

Choose a quiet time, since [going back](#going-back-to-an-earlier-release) loses anything entered after the backup. If no backups are set up yet, set them up first, as [Backing Up Fathom](backing-up-fathom.md) describes.

1. Make a backup:

   ```sh
   /srv/fathom/backup.sh run
   ```

   Go on only if it prints "Backed up Fathom", with no error, and the storage lists a backup from today. With pgBackRest, note the time it finished, with its time zone, as going back needs it.

1. Go into Fathom's folder, and download the new release's Compose file, and its settings to a file of their own, naming the release:

   ```sh
   cd /srv/fathom
   release=v1.0.0
   curl --fail --location --output compose.yaml "https://raw.githubusercontent.com/ribbitworks/fathom/$release/deploy/compose.yaml"
   curl --fail --location --output compose.env.example "https://raw.githubusercontent.com/ribbitworks/fathom/$release/deploy/compose.env.example"
   ```

1. List the settings that only the new release has, and add each to `.env` as its comment in `compose.env.example` describes:

   ```sh
   comm -13 <(grep -o '^[A-Z_]*=' .env | sort) <(grep -o '^[A-Z_]*=' compose.env.example | sort)
   ```

1. In `.env`, set `FATHOM_IMAGE_TAG` to the new release without its `v`, such as `1.0.0`.
1. Pull the new images, then start Fathom, which updates the database first:

   ```sh
   docker compose pull
   docker compose up --detach --no-build --wait
   ```

1. Check that the new release runs: `docker compose ps` lists `proxy`, `app` and `postgres` as up and healthy, each image ending in the new release, and Fathom opens and signs in. If it doesn't start, `docker compose logs migrate app` shows why; if that can't be fixed, [go back](#going-back-to-an-earlier-release).
1. Update the backup script and its image setting, on the key holder's machine too, as [Getting the Script](backing-up-fathom.md#getting-the-script) sets out.

### Going Back to an Earlier Release

Once a release has changed the database, an earlier one may refuse to start on it. Going back therefore means restoring the backup made before the update, on the earlier release.

1. Download the earlier release's `compose.yaml` again, set `FATHOM_IMAGE_TAG` in `.env` to match, and pull its images, as in [Updating](#updating). Don't start it yet.
1. Follow [Over an Installation That Still Runs](backing-up-fathom.md#over-an-installation-that-still-runs) until the current database is deleted. Choose the backup made before the update or, with pgBackRest, the time noted then.
1. Put back the earlier release's backup script and its image setting, on the key holder's machine too.
1. Follow the rest of Over an Installation That Still Runs, which restores the backup and starts Fathom.
1. Check that the earlier release runs, as in [Updating](#updating).

## Changing Fathom's Address

A Fathom already running can move to another name, another port, or both. Its data stays as it is.

### What Changes for Users

- **Signing in:** everyone signs in again at the new address, with the same password.
- **Bookmarks and copied links:** these still give the old address. With the new one in its place, the rest of the link works as before. Links to records in notes need no change, since a note keeps the record's key.
- **The old address:** nothing sends users on to the new one, so tell them before the change.
  - **An old name:** browsers warn that the certificate doesn't match. Fathom has told those that opened it there in the past year to allow no way past the warning.
  - **An old port:** nothing answers there.

### Moving to the New Address

Run every step in `/srv/fathom`. To change only the port, skip the steps for the name and its certificate: 1, 2 and 6.

1. Point the new name at the host in DNS, and get a certificate for it.
1. Copy the certificate and its key over the old ones and make them readable, as [Renewing the Certificate](securing-your-environment.md#renewing-the-certificate) sets out, stopping before its restart.
1. In `.env`, set `FATHOM_PUBLIC_URL` to the new address, and `FATHOM_HTTPS_PORT` if the port changes. Let a new port through the firewall.
1. Start Fathom again, which reads `.env` and the certificate. `docker compose restart` doesn't read `.env`, so it isn't enough:

   ```sh
   docker compose up --detach --no-build --wait
   ```

1. Open the new address, check that the browser shows no warning about the certificate, and sign in.
1. Remove the old name from DNS once no one needs it.
