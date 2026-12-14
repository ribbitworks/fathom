---
title: "Manual Test: Acceptance, Installing Fathom"
category: "How-To"
audience: "Contributors"
applies_to: ["deploy/**", "apps/server/src/**", "apps/web/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/operations/installing-fathom.md", "docs/operations/securing-your-environment.md", "docs/help/working-as-an-administrator.md", "docs/product/roles.md"]
last_updated: "2026-12-14"
---

# Manual Test: Acceptance, Installing Fathom

## Scope

Verifies that Fathom installs by following [Installing Fathom](../../operations/installing-fathom.md), from a release's published images through the first Administrator's first sign-in on an empty database, and that its data stays when it stops and starts. The Administrator then readies the installation for the team, as [Working as an Administrator](../../help/working-as-an-administrator.md) describes:

- Sets Fathom's time zone and the rules for passwords.
- Makes an account for each person on the team, with the role they start with.
- Reads what the access history records, and the starting roles.

It runs on a development machine standing in for a server, with an mkcert certificate standing in for the organization's. It is the first acceptance test: every other one runs on the installation it makes.

- **Starts from:** a machine with no earlier installation of Fathom, and no account.
- **Time:** about 50 minutes, plus the time the images take to download.

## Test Environment

This test, like every acceptance test, doesn't use the clone's development Fathom. It needs:

- A desktop web browser, and one terminal.
- The clone set up as [Development Setup § First Run](../../design/development-setup.md#first-run) describes, so a container runtime with Docker Compose, `openssl` and mkcert are installed, and mkcert's certificate authority is trusted.
- The release under test checked out, such as `git checkout v0.1.0`, for the later tests' files, with its images published, as [Development Setup § Releases](../../design/development-setup.md#releases) sets out.
- No `~/fathom-install` folder.
- No earlier installation on the machine: `docker compose ls --all` lists no project named `fathom`, and `docker volume ls` lists no volume named `fathom_postgres-data`. If one is there, run [Start Again](../manual-test-basics.md#start-again) first.
- Port 10443 free on the machine, `curl` installed, and `ghcr.io` and `raw.githubusercontent.com` within reach.
- A plain text editor, for the password list.

## Test Accounts

This test uses no development account. It creates the Administrator:

- **Administrator:** `install.administrator@fathom.test`, shown in Fathom as "Fathom Administrator". INSTALL-02 creates it, and its password is the one INSTALL-02 prints, until INSTALL-03 changes it to `fictional install password`.

It then creates these accounts, each with the one role it starts with. Each has the password this test writes in the password list, until its holder changes it at their first sign-in, in the test named, to the new password listed:

| Name | Email address | Role | First sign-in | New password |
| --- | --- | --- | --- | --- |
| `Ines Harrow` | `ines.harrow@fathom.test` | Workforce Administrator | [Setting Up Fathom](acceptance-setting-up-fathom-manual-test.md) | `fictional ines password` |
| `Tomas Reed` | `tomas.reed@fathom.test` | Project Manager | [Setting Up Fathom](acceptance-setting-up-fathom-manual-test.md) | `fictional tomas password` |
| `Odile Brandt` | `odile.brandt@fathom.test` | Engineering Director | [Reviewing the Plan](acceptance-reviewing-the-plan-manual-test.md) | `fictional odile password` |
| `Priya Lund` | `priya.lund@fathom.test` | Product Manager | [Planning the Work](acceptance-planning-the-work-manual-test.md) | `fictional priya password` |
| `Dara Finch` | `dara.finch@fathom.test` | Feature Lead | [Staffing the Work](acceptance-staffing-the-work-manual-test.md) | `fictional dara password` |
| `Ada Quill` | `ada.quill@fathom.test` | Engineering Manager | [Staffing the Work](acceptance-staffing-the-work-manual-test.md) | `fictional ada password` |
| `Bram Oakes` | `bram.oakes@fathom.test` | Team Member | [Reading the Plan](acceptance-reading-the-plan-manual-test.md) | `fictional bram password` |
| `Vera Marlow` | `vera.marlow@fathom.test` | Executive | [Reading the Plan](acceptance-reading-the-plan-manual-test.md) | `fictional vera password` |

## Common Procedures

Every command runs in the **Terminal**. [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run. This test adds:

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

### Make an Account

For the name, email address and role a step gives, on the **Accounts** page:

1. Select **New account**.
2. Type the name in **Name**, and the email address in **Email address**.
3. Unless the role is **Team Member**, tick the role under **Roles**, then untick **Team Member**, so only the role given is ticked.
4. Select **Create account**.
5. Select **Copy**.
6. Paste the password into the password list, beside the email address.
7. Select **Done**.
8. Confirm that a notification says "Created the account for" followed by the name.

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses. This test adds:

- **Terminal:** the terminal of the Test Environment, in `~/fathom-install` once Prepare the Installation has run.
- **The document:** [Installing Fathom](../../operations/installing-fathom.md#steps), whose steps INSTALL-01, INSTALL-02 and INSTALL-04 follow.
- **Password list:** a file in the text editor, kept outside the repository, where each new account's password is written beside its email address. Later tests read each password from it for its holder's first sign-in.

## Test Cases

Run the test cases in order. Check each step whose expected result you see, and write anything else under its notes. Where a step can't be followed as the document says, write under its notes what had to change.

[Setting Up Fathom](acceptance-setting-up-fathom-manual-test.md) follows on from the last test case.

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

- [ ] `B973` Type the password INSTALL-02 printed in **Password**.
  - **Expected:** **Password** shows a dot for each character typed.
  - **Notes:**

- [ ] `9381` Select **Sign in**.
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
  - **Expected:**
    - The last lines name the four containers, with no line saying "Error".
    - No line says "Building".
  - **Notes:**

- [ ] `5F51` Reload the browser page.
  - **Expected:**
    - The **Accounts** page shows, still signed in, with no **Sign in** page.
    - The table lists "Fathom Administrator".
  - **Notes:**

### INSTALL-05: The Time Zone Is Set

**Account:** Administrator, `install.administrator@fathom.test`, the same as INSTALL-04.

**Preconditions:** INSTALL-04 done.

- [ ] `8DEE` Look at the left-hand menu.
  - **Expected:**
    - The **Administration** section shows **Accounts**, **Roles** and **Application settings**.
    - The **History** section shows **Access history** and **Mentions**.
    - The **Plan** section shows **Overview** alone.
    - The menu shows no **People** section.
  - **Notes:**

- [ ] `A95D` Select the **Application settings** page in the left-hand menu.
  - **Expected:**
    - **Time zone** reads "America/Vancouver".
    - Under it, "It is" and the time there.
  - **Notes:**

- [ ] `4E44` Select the text in **Time zone**, type `Los`, and choose **America/Los_Angeles**.
  - **Expected:** **Time zone** reads "America/Los_Angeles".
  - **Notes:**

- [ ] `B1AE` Select **Save** under **Time zone**.
  - **Expected:** A notification says "Fathom's time zone is now America/Los_Angeles."
  - **Notes:**

### INSTALL-06: The Rules for Passwords Are Tightened

**Account:** Administrator, `install.administrator@fathom.test`, the same as INSTALL-05.

**Preconditions:** INSTALL-05 done. **Application settings** page open.

- [ ] `C4F3` Read **Password requirements**.
  - **Expected:**
    - **Minimum length** reads "12".
    - The panel's **Save** is turned off.
  - **Notes:**

- [ ] `372D` Replace the text in **Minimum length** with `16`.
  - **Expected:** The panel's **Save** is turned on.
  - **Notes:**

- [ ] `1C40` Select the panel's **Save**.
  - **Expected:**
    - A notification says "Saved the password settings."
    - The panel's **Save** is turned off again.
  - **Notes:**

### INSTALL-07: An Account Is Made for the Workforce Administrator

**Account:** Administrator, `install.administrator@fathom.test`, the same as INSTALL-06.

**Preconditions:** INSTALL-06 done. The password list open in the text editor.

- [ ] `87BF` Select the **Accounts** page in the left-hand menu.
  - **Expected:** The table lists one account, "Fathom Administrator", marked **This account**.
  - **Notes:**

- [ ] `744C` Select **New account**.
  - **Expected:**
    - A dialog titled "New account" opens.
    - **Roles** lists every role, each with a square tick box and its description.
    - Only **Team Member** is ticked.
  - **Notes:**

- [ ] `A169` Type `Ines Harrow` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `46B9` Type `ines.harrow@fathom.test` in **Email address**.
  - **Expected:** **Email address** shows what was typed.
  - **Notes:**

- [ ] `2A0A` Under **Roles**, tick **Workforce Administrator**.
  - **Expected:**
    - **Workforce Administrator** and **Team Member** are ticked.
    - **Default role** is under the roles.
  - **Notes:**

- [ ] `7D9B` Untick **Team Member**.
  - **Expected:**
    - Only **Workforce Administrator** is ticked.
    - **Default role** is gone.
  - **Notes:**

- [ ] `9A0C` Select **Create account**.
  - **Expected:**
    - The dialog is titled "Password for Ines Harrow".
    - It says "This password is shown only once. Ines Harrow must change it at the next sign-in."
  - **Notes:**

- [ ] `388B` Select **Copy**.
  - **Expected:** The button reads **Copied** for a moment.
  - **Notes:**

- [ ] `6C1F` Paste the password into the password list, beside `ines.harrow@fathom.test`.
  - **Expected:** The password list holds the password beside `ines.harrow@fathom.test`.
  - **Notes:**

- [ ] `2F0A` Select **Done**.
  - **Expected:**
    - A notification says "Created the account for Ines Harrow."
    - The row of `Ines Harrow` reads **Workforce Administrator** in **Roles** and "Active" in **Status**.
  - **Notes:**

### INSTALL-08: Accounts Are Made for the Rest of the Team

**Account:** Administrator, `install.administrator@fathom.test`, the same as INSTALL-07.

**Preconditions:** INSTALL-07 done. **Accounts** page open.

- [ ] `6E24` Run Make an Account for `Tomas Reed`, `tomas.reed@fathom.test`, with the role **Project Manager**.
  - **Expected:** The row of `Tomas Reed` reads **Project Manager** in **Roles**.
  - **Notes:**

- [ ] `DCBA` Run Make an Account for `Odile Brandt`, `odile.brandt@fathom.test`, with the role **Engineering Director**.
  - **Expected:** The row of `Odile Brandt` reads **Engineering Director** in **Roles**.
  - **Notes:**

- [ ] `878A` Run Make an Account for `Priya Lund`, `priya.lund@fathom.test`, with the role **Product Manager**.
  - **Expected:** The row of `Priya Lund` reads **Product Manager** in **Roles**.
  - **Notes:**

- [ ] `B2C5` Run Make an Account for `Dara Finch`, `dara.finch@fathom.test`, with the role **Feature Lead**.
  - **Expected:** The row of `Dara Finch` reads **Feature Lead** in **Roles**.
  - **Notes:**

- [ ] `2E08` Run Make an Account for `Ada Quill`, `ada.quill@fathom.test`, with the role **Engineering Manager**.
  - **Expected:** The row of `Ada Quill` reads **Engineering Manager** in **Roles**.
  - **Notes:**

- [ ] `A7EB` Run Make an Account for `Bram Oakes`, `bram.oakes@fathom.test`, with the role **Team Member**.
  - **Expected:** The row of `Bram Oakes` reads **Team Member** in **Roles**.
  - **Notes:**

- [ ] `040F` Run Make an Account for `Vera Marlow`, `vera.marlow@fathom.test`, with the role **Executive**.
  - **Expected:**
    - The row of `Vera Marlow` reads **Executive** in **Roles**.
    - The table lists nine accounts, each with one role, and "Active" in every **Status** cell.
    - The password list holds eight passwords, one beside each email address made in INSTALL-07 and INSTALL-08.
  - **Notes:**

### INSTALL-09: The Access History Records the New Accounts

**Account:** Administrator, `install.administrator@fathom.test`, the same as INSTALL-08.

**Preconditions:** INSTALL-08 done.

- [ ] `C40F` Select the **Access history** page in the left-hand menu.
  - **Expected:**
    - The newest entry reads "Fathom Administrator", then `install.administrator@fathom.test` in brackets, "created the account for" `Vera Marlow`, then `vera.marlow@fathom.test` in brackets.
    - It goes on, dimmed, ": with Executive".
    - It ends in a grey **Worth checking** box.
  - **Notes:**

- [ ] `6DFC` Type `ines` in the search box at the top of the page.
  - **Expected:**
    - One entry is shown, reading "Fathom Administrator", then `install.administrator@fathom.test` in brackets, "created the account for" `Ines Harrow`, then `ines.harrow@fathom.test` in brackets.
    - It goes on, dimmed, ": with Workforce Administrator".
  - **Notes:**

### INSTALL-10: The Roles Page Lists the Starting Roles

**Account:** Administrator, `install.administrator@fathom.test`, the same as INSTALL-09.

**Preconditions:** INSTALL-09 done.

- [ ] `5B9D` Select the **Roles** page in the left-hand menu.
  - **Expected:**
    - The table lists nine roles:
      - **Administrator**
      - **Engineering Director**
      - **Engineering Manager**
      - **Executive**
      - **Feature Lead**
      - **Product Manager**
      - **Project Manager**
      - **Team Member**
      - **Workforce Administrator**
  - **Notes:**

- [ ] `235A` Sign out from the account menu.
  - **Expected:** The **Sign in** page shows.
  - **Notes:**

**Afterwards:** Run [Setting Up Fathom](acceptance-setting-up-fathom-manual-test.md) next, on this installation. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
