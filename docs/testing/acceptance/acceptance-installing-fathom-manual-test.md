---
title: "Manual Test: Acceptance, Installing Fathom"
category: "How-To"
audience: "Contributors"
applies_to: ["deploy/**", "apps/server/src/create-administrator.ts", "apps/web/src/change-password.tsx"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/operations/installing-fathom.md", "docs/operations/securing-your-environment.md"]
last_updated: "2026-12-04"
---

# Manual Test: Acceptance, Installing Fathom

## Scope

Verifies that Fathom installs by following [Installing Fathom](../../operations/installing-fathom.md), from a release's published images through the first Administrator's first sign-in on an empty database, and that its data stays when it stops and starts.

It runs on a development machine standing in for a server, with an mkcert certificate standing in for the organization's. It is the first acceptance test: every other one runs on the installation it makes, starting with [The Team's Accounts](acceptance-team-accounts-manual-test.md).

## Test Environment

This test, like every acceptance test, doesn't use the clone's development Fathom. It needs:

- A desktop web browser, and one terminal.
- The clone set up as [Development Setup § First Run](../../design/development-setup.md#first-run) describes, so a container runtime with Docker Compose, `openssl` and mkcert are installed, and mkcert's certificate authority is trusted.
- The release under test checked out, such as `git checkout v0.1.0`, for the later tests' files, with its images published, as [Development Setup § Releases](../../design/development-setup.md#releases) sets out.
- No `~/fathom-install` folder.
- No earlier installation on the machine: `docker compose ls --all` lists no project named `fathom`, and `docker volume ls` lists no volume named `fathom_postgres-data`. If one is there, run [Start Again](../manual-test-basics.md#start-again) first.
- Port 10443 free on the machine, `curl` installed, and `ghcr.io` and `raw.githubusercontent.com` within reach.
- A plain text editor.

## Test Accounts

This test uses no development account. It creates:

- **Administrator:** `install.administrator@fathom.test`, shown in Fathom as "Fathom Administrator". INSTALL-02 creates it, and its password is the one INSTALL-02 prints, until INSTALL-03 changes it to `fictional install password`.

## Common Procedures

Every command runs in the **Terminal**.

### Prepare the Installation

Follow [Installing Fathom § Steps](../../operations/installing-fathom.md#steps) from the first step as far as setting each setting in `.env`, and stop before pulling the images. Use these values in place of the document's:

| In the document | In this test |
| --- | --- |
| `/srv/fathom` | `~/fathom-install` |
| `sudo`, when making the folders | Nothing: leave it out |
| `release=v0.1.0` | `release=` and the release under test |
| Copying the certificate and its key | `mkcert -cert-file secrets/fathom_tls_cert.pem -key-file secrets/fathom_tls_key.pem localhost` |

In `.env`, set these seven settings, with the release under test, without its `v`, in place of `<release>`:

```text
FATHOM_IMAGE_TAG=<release>
FATHOM_BIND_ADDRESS=127.0.0.1
FATHOM_HTTPS_PORT=10443
FATHOM_PUBLIC_URL=https://localhost:10443
FATHOM_SECRETS_DIR=./secrets
FATHOM_TLS_CERT=./secrets/fathom_tls_cert.pem
FATHOM_TLS_KEY=./secrets/fathom_tls_key.pem
```

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses. This test adds:

- **Terminal:** the terminal of the Test Environment, in `~/fathom-install` once Prepare the Installation has run.
- **The document:** [Installing Fathom](../../operations/installing-fathom.md#steps), whose steps INSTALL-01, INSTALL-02 and INSTALL-04 follow.

## Test Cases

Run the test cases in order, in about 30 minutes, plus the time the images take to download. Check each step whose expected result you see, and write anything else under its notes. Where a step can't be followed as the document says, write under its notes what had to change.

[The Team's Accounts](acceptance-team-accounts-manual-test.md) follows on from the last test case.

### INSTALL-01: Fathom Is Installed and Started

**Account:** None; the first test case.

**Preconditions:** None.

- [ ] `D31B` Run Prepare the Installation.
  - **Expected:**
    - No command prints an error.
    - The Terminal is in `~/fathom-install`, and `ls secrets` lists six files: `fathom_app_password`, `fathom_auth_secret`, `fathom_migrator_password`, `fathom_tls_cert.pem`, `fathom_tls_key.pem` and `postgres_superuser_password`.
  - **Notes:**

- [ ] `6CC7` Follow the document's step that pulls the release's images, and wait for the next prompt.
  - **Expected:**
    - Docker pulls three images from `ghcr.io/ribbitworks`, `fathom-app`, `fathom-postgres` and `fathom-proxy`.
    - No line says "Error" or "denied".
  - **Notes:**

- [ ] `974D` Follow the document's step that starts Fathom, and wait for the next prompt.
  - **Expected:**
    - No line says "Building".
    - The last lines name `fathom-postgres-1`, `fathom-migrate-1`, `fathom-app-1` and `fathom-proxy-1`, with no line saying "Error".
  - **Notes:**

- [ ] `EFDC` Follow the document's step that checks that Fathom is running.
  - **Expected:**
    - Three containers are listed: `fathom-app-1`, `fathom-postgres-1` and `fathom-proxy-1`.
    - Each **STATUS** starts "Up" and ends "(healthy)".
    - The **PORTS** of `fathom-proxy-1` reads `127.0.0.1:10443->8443/tcp`.
  - **Notes:**

### INSTALL-02: The First Administrator Is Created

**Account:** None, the same as INSTALL-01.

**Preconditions:** INSTALL-01 done.

- [ ] `B76F` Follow the document's step that creates the first Administrator, with the address `install.administrator@fathom.test`.
  - **Expected:**
    - A line says "Created the Fathom Administrator account for" followed by `install.administrator@fathom.test`.
    - A line starting "Password: " gives the password. Write it down.
    - The last line says "Fathom shows this password only once, and asks for a new one at first sign-in."
  - **Notes:**

### INSTALL-03: The Administrator Signs In for the First Time

**Account:** Administrator, `install.administrator@fathom.test`, changed from INSTALL-02.

**Preconditions:** INSTALL-02 done. A new browser window open.

- [ ] `A6B4` Open the web address `https://localhost:10443`.
  - **Expected:**
    - A page shows Fathom's name, the **Email address** and **Password** fields, and a **Sign in** button.
    - The browser shows no warning about the certificate.
  - **Notes:**

- [ ] `413C` Type `install.administrator@fathom.test` in **Email address**.
  - **Expected:** **Email address** shows what was typed.
  - **Notes:**

- [ ] `B973` Type the password INSTALL-02 printed in **Password**, and select **Sign in**.
  - **Expected:**
    - A page headed **Change password** shows.
    - It says "Fathom generated this password. A new password is required to continue."
    - It offers **Sign out** and **Change password**, with no left-hand menu.
  - **Notes:**

- [ ] `9C83` Type the password INSTALL-02 printed in **Current password**.
  - **Expected:** **Current password** shows a dot for each character typed.
  - **Notes:**

- [ ] `BC2B` Type `fictional install password` in **New password**.
  - **Expected:** **New password** shows a dot for each character typed.
  - **Notes:**

- [ ] `1553` Type `fictional install password` in **New password again**.
  - **Expected:** **New password again** shows a dot for each character typed.
  - **Notes:**

- [ ] `E7BC` Select **Change password**.
  - **Expected:**
    - A notification says "The password has been changed, and every other session has been signed out."
    - Fathom opens on the **Overview**, with the left-hand menu.
  - **Notes:**

- [ ] `C2D0` Select the **Accounts** page in the left-hand menu.
  - **Expected:** The table lists one account, "Fathom Administrator", with the email address `install.administrator@fathom.test` and **Status** "Active".
  - **Notes:**

### INSTALL-04: The Data Stays When Fathom Stops and Starts

**Account:** Administrator, `install.administrator@fathom.test`, the same as INSTALL-03.

**Preconditions:** INSTALL-03 done. **Accounts** page open.

- [ ] `DF5F` In the Terminal, stop Fathom, as [Stopping and Updating](../../operations/installing-fathom.md#stopping-and-updating) sets out.
  - **Expected:** Each of the four containers is listed as removed, with no line saying "Error".
  - **Notes:**

- [ ] `F87A` Start Fathom again, as the same section sets out, and wait for the next prompt.
  - **Expected:** The last lines name the four containers, with no line saying "Error", and nothing is built.
  - **Notes:**

- [ ] `5F51` Reload the browser page.
  - **Expected:**
    - The **Accounts** page shows, still signed in, with no **Sign in** page.
    - The table lists "Fathom Administrator", as before.
  - **Notes:**

**Afterwards:** Run [The Team's Accounts](acceptance-team-accounts-manual-test.md) next, on this installation, staying signed in. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
