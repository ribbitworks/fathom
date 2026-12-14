# Fathom: Running Fathom for Yourself on Windows

**Last updated:** 2026-12-14

How to run Fathom on your own Windows 11 PC, used only by you from your own Windows account: to try it, to plan alone, or until you have a server. Fathom runs in Ubuntu, a Linux system that Windows runs for you with WSL (the Windows Subsystem for Linux), and you use it from a browser on Windows.

These steps follow [Installing Fathom](installing-fathom.md) and spell out only what differs on Windows, and what someone new to WSL needs. [Supported Platforms](supported-platforms.md#server-platforms) and [Securing Your Environment](securing-your-environment.md#on-windows-11-with-wsl2) set out the rest. If others will use Fathom, run it on a server instead.

## Before You Start

- **Windows 11, version 22H2 or later:** press Win+R, type `winver` and press Enter. The window shows a version such as 23H2 or 24H2.
- **An x64 PC:** open **Settings** > **System** > **About**. Under **Device specifications**, **System type** says "x64-based processor".
  - Fathom's images are built for x64 Linux alone, as [Supported Platforms](supported-platforms.md) sets out.
  - Windows on Arm, with an "ARM-based processor", isn't supported: WSL there runs Linux for Arm, which can't run Fathom's images without emulation that Fathom isn't tested on.
- **Virtualization turned on:** press Ctrl+Shift+Esc to open Task Manager, then select **Performance** > **CPU**. Below the graph, it says "Virtualization: Enabled".
  - If it says "Disabled", turn it on in the PC's firmware settings, as Microsoft's [Enable virtualization on Windows](https://support.microsoft.com/windows/c5578302-6e43-4b4b-a449-8ced115f58e1) describes.
  - The setting is often called Intel VT-x, AMD-V or SVM, and its place differs by maker.
- **Disk space:** at least 20 GB free on drive C:, for Ubuntu, Docker, Fathom's images and its database. Files in Fathom can make the database up to 5 GB larger, or more if you raise `FATHOM_FILE_STORAGE_GB`.
- **An administrator:** for the three steps that change Windows itself: turning WSL on, the task that starts Fathom with Windows, and encrypting the drive.
- **A password manager:** for the passwords and secrets these steps make.

### Which Account Runs Each Step

Ubuntu, the `.wslconfig` settings file and the certificate trust all belong to the Windows account that sets them up. Sign in to Windows as the account that will use Fathom, and do every step there.

- **Terminal:** right-click **Start** and choose **Terminal**. It opens PowerShell as your own account. Use it unless a step says otherwise.
- **Terminal (Admin):** right-click **Start** and choose **Terminal (Admin)**, only where a step says so.
  - **On an administrator account:** Windows asks only to confirm, and it still runs as you.
  - **On a standard account:** Windows asks for an administrator's password, and the terminal runs as that administrator. `$env:USERPROFILE` and `$env:USERNAME` then name the administrator.
  - **Why it matters:** a file or Ubuntu made in that terminal lands in the administrator's account, where yours never sees it.
- **Ubuntu:** open **Ubuntu** from the Start menu, once it's installed. Its window takes Linux commands.

## Installing WSL and Ubuntu

1. Open **Terminal (Admin)**, and turn WSL on, without Ubuntu yet:

   ```powershell
   wsl --install --no-distribution
   ```

   It turns on the Windows features WSL needs, and says when it's done.

1. Restart Windows, and sign in again as your own account.
1. Open **Terminal (Admin)** again, and update WSL:

   ```powershell
   wsl --update
   ```

   It installs the newest WSL, or says that it already has. This is the last administrator step until [Starting Fathom With Windows](#starting-fathom-with-windows).

1. Open **Terminal**, as yourself, and install Ubuntu:

   ```powershell
   wsl --install -d Ubuntu
   ```

   It downloads Ubuntu, then opens it, and asks you to create a default Unix user account. If Terminal says `wsl` isn't recognized, or shows WSL's help instead, go back to step 1.

1. Type a user name for Ubuntu, such as `alex`, in lowercase letters, and press Enter. Then type a password twice. Nothing shows as you type it; that's normal.
   - **What they're for:** this user name and password belong to Ubuntu alone, not to your Windows account. Ubuntu signs you in as this user each time it opens.
   - **The password:** Ubuntu asks for it when a command starts with `sudo`, which runs it as Ubuntu's administrator. Save it in your password manager.
   - **If you lose it:** Microsoft's [Set up your Linux username and password](https://learn.microsoft.com/windows/wsl/setup/environment#set-up-your-linux-username-and-password) says how to reset it.
   - **It worked when:** the window shows a prompt such as `alex@my-pc:~$`.
1. In **Terminal**, check that Ubuntu is installed for your account:

   ```powershell
   wsl -l -v
   ```

   - **Expect:** a line whose name is exactly `Ubuntu`, with a state of `Running` or `Stopped` and a version of `2`. Later steps use that name.
   - **If it lists no distributions:** Ubuntu was installed for another account. Run `wsl --install -d Ubuntu` again in **Terminal**, as yourself.
   - **If the name differs,** such as `Ubuntu-24.04`: use that name wherever a step below says `Ubuntu`.

To open Ubuntu later, type `Ubuntu` in the Start menu and select it. Each step below says whether its command goes in Ubuntu or in **Terminal**. To paste a copied command into either, press Ctrl+Shift+V.

## Setting Up WSL

Two settings in `.wslconfig`, a file in your Windows user folder, let a Windows browser reach Fathom and keep Ubuntu running once its window is closed. Microsoft's [WSL settings](https://learn.microsoft.com/windows/wsl/wsl-config#configuration-settings-for-wslconfig) list them.

1. In **Terminal**, check which folder is yours:

   ```powershell
   echo $env:USERPROFILE
   ```

   It shows your own folder, such as `C:\Users\alex`. If it names another account, close it and open **Terminal**, not **Terminal (Admin)**.

1. Open the file in Notepad, naming it in full, so Notepad doesn't add `.txt`:

   ```powershell
   notepad "$env:USERPROFILE\.wslconfig"
   ```

   Notepad asks whether to create a new file. Select **Yes**.

1. Type or paste exactly this:

   ```ini
   [wsl2]
   networkingMode=mirrored

   [general]
   instanceIdleTimeout=-1
   ```

   - `networkingMode=mirrored` shares Windows' network with Ubuntu. Windows and Ubuntu then reach each other at `localhost`, as Microsoft's [networking page](https://learn.microsoft.com/windows/wsl/networking#identify-ip-address) says, so `https://localhost` in a Windows browser reaches Fathom.
   - `instanceIdleTimeout=-1` keeps Ubuntu running when no window is open. Otherwise WSL stops it 15 seconds after its last window closes, and Fathom with it.
1. Press Ctrl+S to save, and close Notepad.
1. Check the file's name:

   ```powershell
   dir "$env:USERPROFILE\.wslconfig*"
   ```

   It lists `.wslconfig` alone. If it lists `.wslconfig.txt`, see [When Something Goes Wrong](#when-something-goes-wrong).

1. Stop WSL, so it reads the settings when Ubuntu next opens:

   ```powershell
   wsl --shutdown
   ```

## Installing Docker Engine

Fathom runs in Docker Engine, installed inside Ubuntu. Never install Docker Desktop for Fathom, as [Securing Your Environment](securing-your-environment.md#on-windows-11-with-wsl2) sets out.

1. Open Ubuntu, and follow Docker's [Install Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/#install-using-the-repository), under "Install using the apt repository":
   - **Its first step:** paste its command block into Ubuntu. It sets up Docker's package source.
   - **Its second step:** paste only the block under the **Latest** tab, not **Specific version**. It installs Docker Engine and Docker Compose.
   - **Its third step:** skip it; step 4 below runs the same test without `sudo`.
   - **Prompts:** `sudo` asks for your Ubuntu password, and `apt` may ask whether to continue: type `Y` and press Enter.
   - **Skip** its "Uninstall old versions" section, which a new Ubuntu doesn't need.
1. Let your Ubuntu user run Docker without `sudo`, as Docker's [Linux post-installation steps](https://docs.docker.com/engine/install/linux-postinstall/#manage-docker-as-a-non-root-user) describe. Installing Docker already made the `docker` group, so only add yourself to it:

   ```sh
   sudo usermod -aG docker $USER
   ```

   Being in this group gives the same power as Ubuntu's administrator, which suits a PC only you use.

1. Close Ubuntu's window. In **Terminal**, stop Ubuntu, so it picks up the group when it opens again:

   ```powershell
   wsl --terminate Ubuntu
   ```

1. Open Ubuntu again, and check that Docker runs:

   ```sh
   docker run hello-world
   ```

   It downloads a small test image, and prints "Hello from Docker!".

1. Check that Docker Compose is there with `docker compose version`. It prints a version number.

## Making a Certificate Windows Trusts

Fathom serves only HTTPS, so your browser needs a certificate for `localhost` that it trusts. [mkcert](https://github.com/FiloSottile/mkcert), an open-source tool used widely for this, makes a local root certificate, and from it the certificate for `localhost`.

Everything is made inside Ubuntu, and only the root's public certificate is added to Windows:

- The root's private key and Fathom's own key never leave Ubuntu, and are never copied.
- mkcert comes from Ubuntu's own package archive, so Ubuntu's updates keep it current.
- Windows needs only the public certificate, added to your own account's trusted certificates, so no administrator is needed.

Install mkcert now, in Ubuntu, with `openssl`, which [Installing Fathom](installing-fathom.md#prerequisites) needs:

```sh
sudo apt install mkcert openssl
```

The certificate itself is made later, as [When Installing Reaches the Certificate](#when-installing-reaches-the-certificate) sets out, since it goes in a folder that Installing Fathom's first step makes.

### When Installing Reaches the Certificate

Run these when Installing Fathom says to copy the certificate into the secrets folder, instead of copying one.

1. In Ubuntu, in `/srv/fathom`, make the certificate in the secrets folder:

   ```sh
   mkcert -cert-file secrets/fathom_tls_cert.pem -key-file secrets/fathom_tls_key.pem localhost
   ```

   - **Expect:** it says it created a new local CA, the root, then a certificate valid for "localhost", and the date it will expire, a little over two years away.
   - **Its note:** it also says the local CA is not installed in the system trust store, and suggests `mkcert -install`. Ignore it, and don't run `mkcert -install`: step 3 makes Windows trust the root instead.
1. Find the root's folder with `mkcert -CAROOT`. It prints `/home/<your Ubuntu user>/.local/share/mkcert`.
1. Trust the root in Windows. In **Terminal**, as yourself, with your Ubuntu user name in place of `alex`:

   ```powershell
   certutil -user -addstore Root "\\wsl.localhost\Ubuntu\home\alex\.local\share\mkcert\rootCA.pem"
   ```

   - **Expect:** Windows warns that you're about to install a certificate claiming to represent "mkcert alex@...". Check that it names mkcert, and select **Yes**.
   - **It worked when:** the command ends "command completed successfully".

Use Edge or Chrome for Fathom: both use these trusted certificates. Firefox keeps its own list, so it may warn about the certificate.

### What the Root Means for Your Security

- **It's trusted for every site:** anyone with its private key, `rootCA-key.pem` in mkcert's folder, can make a certificate for any website that your Windows browsers trust, and so pose as that site to you.
- **Keep the key private:** never copy it out of Ubuntu, share it, or put it in a backup. It's needed again only to renew Fathom's certificate.
- **Remove it when you're done:** take the root out of Windows' trusted certificates when you stop running Fathom on this PC, as [Removing Fathom](#removing-fathom) sets out.

## Installing Fathom in Ubuntu

In Ubuntu, follow [Installing Fathom](installing-fathom.md#steps), with these differences:

- **The host:** this Ubuntu, with the Ubuntu user you made as the account that runs Fathom. Docker Engine, Docker Compose, `curl` and `openssl` are already installed.
- **Copying the certificate:** instead of copying one, make it and trust its root, as [When Installing Reaches the Certificate](#when-installing-reaches-the-certificate) sets out, then go on to the next step in Installing Fathom.
- **In `.env`:**
  - `FATHOM_BIND_ADDRESS=127.0.0.1`, so only this PC reaches Fathom.
  - `FATHOM_HTTPS_PORT=443`. If something on Windows already uses port 443, choose another, such as `8443`.
  - `FATHOM_PUBLIC_URL=https://localhost`, or with the port when it isn't 443, such as `https://localhost:8443`.
  - The certificate's two files are where `FATHOM_TLS_CERT` and `FATHOM_TLS_KEY` already point.
- **No firewall rule:** skip the Hyper-V firewall rule in [Securing Your Environment](securing-your-environment.md#on-windows-11-with-wsl2), since nothing outside this PC reaches `127.0.0.1`.
- **The first Administrator:** use your own email address.

## Using Fathom From Windows

1. In Edge or Chrome on Windows, open `https://localhost`, or the address in `FATHOM_PUBLIC_URL`.

   The **Sign in** page opens, with no warning about the certificate.

1. Sign in as the first Administrator, with the password Installing Fathom printed, and change it, as [Installing Fathom § Verification](installing-fathom.md#verification) sets out. Save the new password in your password manager.

## Keeping It Running

- **Closing Ubuntu's window:** Fathom keeps running, since `instanceIdleTimeout=-1` keeps Ubuntu running.
- **Restarting Windows:** stops Ubuntu, and nothing starts it again until something opens it. Once Ubuntu starts, Docker starts Fathom by itself.

### Starting Fathom With Windows

A task in Task Scheduler starts Ubuntu when Windows starts, before you sign in. It runs as your own account, so it needs that account's Windows password: an account that has none, or signs in only with a PIN and has no password set, can't use it. Use the fallback in [Other Faults](#other-faults) instead.

1. Type `Task Scheduler` in the Start menu. Right-click it and choose **Run as administrator**, then approve.
1. In the **Action** menu, choose **Create Task**.
1. On the **General** tab:
   1. In **Name**, type `Start Fathom`.
   1. Under **When running the task, use the following user account**, check that it names your own account. On a standard account it names the administrator: select **Change User or Group**, type your own user name, and select **OK**.
   1. Select **Run whether user is logged on or not**. Leave **Do not store password** cleared.
1. On the **Triggers** tab, select **New**. In **Begin the task**, choose **At startup**, and select **OK**.
1. On the **Actions** tab, select **New**. In **Action**, choose **Start a program**.
   1. In **Program/script**, type `wsl.exe`.
   1. In **Add arguments**, type `-d Ubuntu --exec /bin/true`.
   1. Select **OK**.
1. On the **Conditions** tab, clear **Start the task only if the computer is on AC power**, so it runs on a laptop's battery too.
1. Select **OK**. Windows asks for the password of the account the task runs as: your own, even if an administrator opened Task Scheduler. For a Microsoft account, it's that account's password, not your PIN.

Test it before restarting:

1. In **Terminal**, run `wsl --shutdown`, then `wsl -l -v`. It lists `Ubuntu` as `Stopped`.
1. In Task Scheduler, select **Task Scheduler Library**, right-click **Start Fathom**, and choose **Run**.
1. Run `wsl -l -v` again. It lists `Ubuntu` as `Running`.
1. In Task Scheduler, press F5. The task's **Last Run Result** says "The operation completed successfully. (0x0)".

Then restart Windows, and before opening Ubuntu:

1. Run `wsl -l -v` in **Terminal**. It lists `Ubuntu` as `Running`.
1. Open `https://localhost` in your browser. The **Sign in** page opens.

## Keeping It Safe

[Securing Your Environment](securing-your-environment.md) applies to this PC too. These are the parts that need doing on Windows.

### Encrypting the Drive

Ubuntu's virtual disk, which holds Fathom's database and secrets, is a file under `%LocalAppData%\wsl`, on drive C:. An administrator signs in to Windows to turn on encryption:

- **Windows 11 Pro:** type `BitLocker` in the Start menu, select **Manage BitLocker**, then **Turn on BitLocker** next to drive C:, as Microsoft's [BitLocker Drive Encryption](https://support.microsoft.com/windows/bitlocker-drive-encryption-76b92ac9-1040-48d6-9f5f-d14b3c5fa178) describes.
- **Windows 11 Home:** open **Settings** > **Privacy & security** > **Device encryption**, and turn it on, as Microsoft's [Device encryption in Windows](https://support.microsoft.com/windows/device-encryption-in-windows-cf7e2b6f-3e70-4882-9532-18633605b7df) describes.
- **If neither is offered:** the PC doesn't meet their needs. Microsoft's Device encryption page says how to check, in System Information. Then keep only data you could afford to lose on this PC, and move to a server, or a PC that encrypts, before real data goes in.
- **The recovery key:** save it in your password manager. Without it, a locked drive can't be read.

### Who Can Read Fathom's Data

- **Your Windows account:** anyone signed in as you, or any program you run, can open Ubuntu as its administrator, with no password, and read the database and secrets. Lock the PC when you leave it, with Win+L.
- **Windows administrators:** any administrator account on the PC can open Ubuntu's virtual disk.
- **Other standard accounts:** can't open your Ubuntu or its files.
  - **The Sign in page:** while your Ubuntu runs, another account on this PC can open `https://localhost` and reach it. Only Fathom's sign-in protects the data from them.
  - **Their own WSL:** if they run something on port 443 in mirrored mode too, one of you can't start it.

### Secrets and Backups

- **Keep the secrets in a password manager:** the four secrets in `/srv/fathom/secrets`, your Ubuntu password, your Fathom password and the drive's recovery key. Never the root's private key, which stays in Ubuntu.
- **Change a secret in Ubuntu:** if one may have been seen, change it in Ubuntu, in `/srv/fathom`, as [Securing Your Environment § Changing Passwords and Secrets](securing-your-environment.md#changing-passwords-and-secrets) sets out.
- **Back up each night, off the PC:** set up encrypted backups as [Backing Up Fathom](backing-up-fathom.md) sets out, before real data goes in. What differs for one person is below.
- **Keep it patched:** update Windows, WSL with `wsl --update` in **Terminal (Admin)**, and Ubuntu, which also updates Docker and mkcert, with `sudo apt update && sudo apt upgrade` in Ubuntu.

### Backups for One Person

- **Choose age:** [Backing Up Fathom](backing-up-fathom.md#choosing-an-option) recommends it unless something else applies. With it, this PC holds only the public key, so the backups it makes can be read only with a private key kept elsewhere.
- **You are the key holder:** keep the private key off this PC, in your password manager or on a second device you own, so a lost or broken PC doesn't take the backups with it.
- **Store them off the PC:** on another computer, or in cloud storage, as [Storing Backups Off the Host](backing-up-fathom.md#storing-backups-off-the-host) sets out.
- **Testing restores needs another machine:** with age, the monthly test runs on the key holder's machine, which needs Docker Engine and the private key, as [Testing That Backups Restore](backing-up-fathom.md#testing-that-backups-restore) sets out. Use a second computer, never this PC.
- **Emailed results need set-up:** the timers in [Scheduling](backing-up-fathom.md#scheduling) send results with a `mail` command, which Ubuntu on WSL can't send until you set one up. Until then, check each morning with `journalctl --unit fathom-backup@run.service`.
- **When the PC was off:** the timer runs a missed backup when Ubuntu next starts, so it relies on [Starting Fathom With Windows](#starting-fathom-with-windows).

## Updating, Moving and Removing

### Updating

- **Fathom:** update it in Ubuntu, as [Installing Fathom § Stopping and Updating](installing-fathom.md#stopping-and-updating) sets out.
- **The certificate:** it expires after a little over two years. The root stays trusted, so Windows needs nothing.

To renew the certificate before it expires, in Ubuntu, in `/srv/fathom`:

1. Make it again with the `mkcert` command in [When Installing Reaches the Certificate](#when-installing-reaches-the-certificate).
1. Run `chmod 644 secrets/*`.
1. Stop Fathom with `docker compose down`, then start it with `docker compose up --detach --no-build --wait`.

### Moving to a Server

1. Install Fathom on the server, as [Installing Fathom](installing-fathom.md) sets out, with a certificate for the server's own name.
1. Restore your newest backup there, as [Backing Up Fathom § Restoring](backing-up-fathom.md#restoring) sets out.
1. Check that you can sign in there and find your data, then remove Fathom from this PC as below.

### Removing Fathom

Removing Ubuntu deletes Fathom, its database and mkcert's root key for good. Make a last backup first if you want to keep the data.

1. In **Terminal**, delete Ubuntu and everything in it:

   ```powershell
   wsl --unregister Ubuntu
   ```

   `wsl -l -v` then no longer lists it.

1. Remove the root from Windows:
   1. Type `Manage user certificates` in the Start menu, and open it.
   1. Open **Trusted Root Certification Authorities** > **Certificates**.
   1. Right-click the certificate whose **Issued To** begins "mkcert", choose **Delete**, and select **Yes**.
1. In Task Scheduler, run as administrator, right-click **Start Fathom** in **Task Scheduler Library**, choose **Delete**, and select **Yes**.
1. If no other Linux uses WSL on this PC, delete `.wslconfig` with `del "$env:USERPROFILE\.wslconfig"` in **Terminal**.

## When Something Goes Wrong

### Installing

- **Error 0x80370102, or "Virtualization: Disabled":** virtualization is off in the PC's firmware. Turn it on as [Before You Start](#before-you-start) sets out, then run the step again. Microsoft's [WSL troubleshooting](https://learn.microsoft.com/windows/wsl/troubleshooting) lists other install errors.
- **The file is `.wslconfig.txt`:** WSL ignores it. Rename it in **Terminal**, then run `wsl --shutdown`:

  ```powershell
  Rename-Item "$env:USERPROFILE\.wslconfig.txt" .wslconfig
  ```

- **`wsl -l -v` lists no distributions:** Ubuntu was installed by another account, such as in **Terminal (Admin)** on a standard account. Run `wsl --install -d Ubuntu` in **Terminal**, as yourself.
- **Docker says "permission denied" and names `docker.sock`:** Ubuntu hasn't picked up the `docker` group.
  1. Run `id` in Ubuntu. If it doesn't list `docker`, run the `usermod` command in [Installing Docker Engine](#installing-docker-engine) again.
  1. Run `wsl --terminate Ubuntu` in **Terminal**, and open Ubuntu again.

### Docker Isn't Running

If `systemctl is-active docker` in Ubuntu doesn't say `active`, Ubuntu may not be running systemd, which starts Docker.

1. Run `ps -p 1 -o comm=`. If it prints `systemd`, run `sudo systemctl start docker`, and stop here.
1. Run `cat /etc/wsl.conf`. If it has no `systemd=true` line under `[boot]`, open it with `sudo nano /etc/wsl.conf`.
1. At the end of the file, add these two lines, leaving the rest as it is:

   ```ini
   [boot]
   systemd=true
   ```

1. Press Ctrl+O, then Enter to save, and Ctrl+X to close.
1. Run `wsl --shutdown` in **Terminal**, and open Ubuntu again.

### The Browser Warns About the Certificate

- **The root isn't trusted:** run the `certutil` command in [When Installing Reaches the Certificate](#when-installing-reaches-the-certificate) again. Then close every browser window and open it again.
- **The address:** open `https://localhost`, not `https://127.0.0.1`, since the certificate names only `localhost`.
- **Firefox:** use Edge or Chrome instead.
- **It has expired:** make it again, as [Updating](#updating) sets out.

### The Page Doesn't Load

When the browser can't connect at all, or says the connection was refused:

1. Run `wsl -l -v` in **Terminal**. If Ubuntu is `Stopped`, see [Fathom Stops After a Restart](#fathom-stops-after-a-restart).
1. In Ubuntu, in `/srv/fathom`, run `docker compose ps`. `proxy`, `app` and `postgres` are up and healthy, and `proxy` shows `127.0.0.1:443->8443/tcp`, or your port. If not, `docker compose logs app` shows why.
1. In Ubuntu, run `curl --insecure --head https://localhost`, or with your port. A reply that starts `HTTP/` means Fathom answers inside Ubuntu, and the fault is between Windows and Ubuntu.
1. Check that `.wslconfig` holds `networkingMode=mirrored` under `[wsl2]`. Run `wsl --shutdown` in **Terminal**, open Ubuntu, and try the browser again.
1. If it still doesn't load, use WSL's default networking instead, which also passes `localhost` from Windows to Ubuntu, as Microsoft's [networking page](https://learn.microsoft.com/windows/wsl/networking#accessing-linux-networking-apps-from-windows-localhost) says. Delete the `[wsl2]` and `networkingMode=mirrored` lines from `.wslconfig`, then run `wsl --shutdown`.
1. If even that fails, a Hyper-V firewall setting may block it. In **Terminal (Admin)**, allow Fathom's port from this PC alone, putting your port in place of `443` if it differs, then try again:

   ```powershell
   New-NetFirewallHyperVRule -Name "Fathom" -DisplayName "Fathom" -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalPorts 443 -RemoteAddresses 127.0.0.1
   ```

### Fathom Stops After a Restart

1. Run `wsl -l -v` in **Terminal**. If Ubuntu is `Stopped`, the task didn't run.
1. In Task Scheduler, select the task, press F5, and check its **Last Run Result**. Right-click it and choose **Run** to try it.
1. If Ubuntu stops again soon after, check `.wslconfig` holds `instanceIdleTimeout=-1` under `[general]`.

### Other Faults

- **Starting Fathom says the address is already in use:** something on Windows uses port 443. Set `FATHOM_HTTPS_PORT` to another port, such as `8443`, and add it to `FATHOM_PUBLIC_URL`. Then start Fathom again.
- **The task won't save, or never runs as you:** Windows may refuse to run a task as your account before you sign in. Then use the fallback, which starts Fathom when you sign in:
  1. Open the task, and on **Triggers**, change **At startup** to **At log on**.
  1. On **General**, select **Run only when user is logged on**.
