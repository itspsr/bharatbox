# BharatBox

**Family photos and a private locker on your own hardware. ₹0/month for software.** Five-minute Wi-Fi setup is a target. Electricity, hardware and independent backups cost extra.

[![Release](https://img.shields.io/github/v/release/itspsr/bharatbox?include_prereleases)](https://github.com/itspsr/bharatbox/releases)
[![Downloads](https://img.shields.io/github/downloads/itspsr/bharatbox/total)](https://github.com/itspsr/bharatbox/releases)
[![Stars](https://img.shields.io/github/stars/itspsr/bharatbox)](https://github.com/itspsr/bharatbox)

[हिन्दी](README.hi.md) · [Download & checksums](https://itspsr.github.io/bharatbox/download.html#builds) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changes](CHANGELOG.md)

![BharatBox Drive workspace with sample files](docs/tour/workspace-small.webp)

## Start with one family photo

1. Extract the portable package, open Start BharatBox and display the QR code.
2. Scan with your phone camera on trusted Wi-Fi. Send a sample photo, refresh the desktop page and open the copy.
3. Stop sharing and verify an independent backup. **Portable is unencrypted. Use the separate full server for Vault and scheduled backups.**

| Edition | What works today | Planned |
| --- | --- | --- |
| [Full server](docs/INSTALL.md) | Compose, photo timeline, Drive, Notes, Reminders, Sheets, Vault up to 32 MiB, Study Hub beta | GB Vault, live co-editing |
| [Android](https://itspsr.github.io/bharatbox/android.html) | Flutter beta, private server QR, scheduled folder jobs, Pocket Server | Store signing and device validation |
| [iOS](docs/IOS_SIDELOAD.md) | Flutter developer build | TestFlight and App Store |
| [Windows, Mac and Linux](https://github.com/itspsr/bharatbox/releases) | Portable beta package targets EXE, ZIP, universal DMG and x64 DEB. See attached files per build | Installer, notarization and AppImage |
| [Pendrive and Pi](docs/PENDRIVE.md) | Manual USB launch on compatible desktop | Auto-start and Pi image |

**Which service?** Google Photos and iCloud provide managed photo libraries. DigiLocker is for official issued documents. BharatBox stores your personal copies on hardware you maintain. No government verification or affiliation.

**No router?** Try [hotspot mode](docs/HOTSPOT_MODE.md). **Away from home?** Follow [private access](docs/REMOTE_ACCESS.md). **Drive failure?** Follow [recovery](docs/backup.md). [Build from source](docs/BUILDING.md) · [Study Hub](docs/STUDY_HUB.md) · [Mac](docs/MACOS_GATEKEEPER.md) · [Optional services design](docs/ARCHITECTURE.md).

 [Connect a local MCP client](mcp/README.md) · Six read-only tools by default · [Docker setup](mcp/README.md#docker)

**[Try the live demo →](https://itspsr.github.io/bharatbox/try.html)** · No login required · Sample data resets after 15 minutes

[Explore more tools on ToolIndex](https://toolindex.org/) · [Watch Android setup in 60 seconds](https://itspsr.github.io/bharatbox/android.html#video) · [Compare options](https://itspsr.github.io/bharatbox/compare.html) · [Request a feature or vote](https://github.com/itspsr/bharatbox/discussions/34)

![BharatBox — Your personal cloud, on your server. Files, photos, notes, reminders and sheets.](docs/bharatbox.svg)

<div align="center">

[![Web, API and recovery tests](https://github.com/itspsr/bharatbox/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/itspsr/bharatbox/actions/workflows/ci.yml)
[![Flutter and Android build](https://github.com/itspsr/bharatbox/actions/workflows/mobile.yml/badge.svg?branch=main)](https://github.com/itspsr/bharatbox/actions/workflows/mobile.yml)
[![AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0-145749)](LICENSE)
[![Docker Compose](https://img.shields.io/badge/setup-Docker%20Compose-1769ac)](#local-setup)
[![Help triage BharatBox issues on CodeTriage](https://www.codetriage.com/itspsr/bharatbox/badges/users.svg)](https://www.codetriage.com/itspsr/bharatbox)

**[Website](https://itspsr.github.io/bharatbox/) · [Install](#local-setup) · [Documentation](https://itspsr.github.io/bharatbox/docs.html) · [Android & iOS](https://itspsr.github.io/bharatbox/download.html) · [FAQ](https://itspsr.github.io/bharatbox/faq.html) · [Roadmap](https://itspsr.github.io/bharatbox/roadmap.html)**

</div>

**[v2.0.0 family preview](https://github.com/itspsr/bharatbox/releases/tag/v2.0.0) · [Android debug APK](https://github.com/itspsr/bharatbox/releases/download/v2.0.0/BharatBox-v2.0.0-debug.apk) · [Verify downloads](https://github.com/itspsr/bharatbox/releases/download/v2.0.0/SHA256SUMS)**

**[Previous Android Beta 15 · 182 MiB](https://github.com/itspsr/bharatbox/releases/download/android-v0.1.0-beta.15/BharatBox-android-beta.15.apk)** · [Setup & checksum](https://itspsr.github.io/bharatbox/android.html) · [Release notes](https://github.com/itspsr/bharatbox/releases/tag/android-v0.1.0-beta.15)

Pocket Server 3.2 detects a single compatible USB drive and checks it before pairing. Choose English, हिन्दी or বাংলা for setup tips. This is a debug-signed beta. Export Pocket files before reinstalling.

## About

BharatBox is an open-source personal cloud for your own server. Share a folder’s files, organize a family album or maintain a budget in a spreadsheet. The web workspace brings six tools together with one account.

> [!IMPORTANT]
> **Development preview.** Start with sample files, keep independent backups and [test recovery](docs/backup.md). Review [verified features and limitations](STATUS.md) before migrating data.

## Choose a setup

| Goal | Guides |
| --- | --- |
| Plan a home server | [Personal cloud storage without subscription](https://itspsr.github.io/bharatbox/) · [Indian open-source cloud storage](https://itspsr.github.io/bharatbox/about.html) |
| Reuse hardware | [Turn an old Android phone into cloud storage](https://itspsr.github.io/bharatbox/phone.html) · [Convert an external HDD into a personal cloud](https://itspsr.github.io/bharatbox/storage.html) |
| Move from Google tools | [Free Google Drive alternative](https://itspsr.github.io/bharatbox/bharatbox-vs-google-drive.html) · [Self-hosted Google Photos alternative](https://itspsr.github.io/bharatbox/photos.html) · [Open-source Google Workspace alternative](https://itspsr.github.io/bharatbox/compare.html) |
| Compare self-hosted apps | [Nextcloud alternative for personal files](https://itspsr.github.io/bharatbox/bharatbox-vs-nextcloud.html) · [Immich alternative for photos and files](https://itspsr.github.io/bharatbox/bharatbox-vs-immich.html) |

## Quick start

[Try six apps without login](https://itspsr.github.io/bharatbox/try.html) · [30-second tour](https://itspsr.github.io/bharatbox/#watch) · [Compare costs](https://itspsr.github.io/bharatbox/compare.html) · [हिन्दी गाइड](https://itspsr.github.io/bharatbox/hindi.html) · [Join beta testing](https://itspsr.github.io/bharatbox/test.html) · [Vote](https://itspsr.github.io/bharatbox/test.html#vote) · [Phone hosting research](https://itspsr.github.io/bharatbox/phone.html)

<img src="docs/box.gif" alt="BharatBox layered logo" width="100" align="right">

- **Explore on Android** · [Get v2.0.0 preview](https://itspsr.github.io/bharatbox/android.html) and choose **Try demo**.
- **Host on your computer** · Start Docker with Compose v2, [download the ZIP](https://github.com/itspsr/bharatbox/archive/refs/heads/main.zip) and extract it to a permanent folder. In the folder containing `compose.yaml`, run `docker compose up -d --build --wait`. Open [localhost:8080](http://localhost:8080). For easier updates, use the [Git installation](#local-setup).
- **Connect your phone** · Follow the [private HTTPS guide](https://itspsr.github.io/bharatbox/server.html). Scan the server QR or enter the hostname. Tap **Where do I get a server?** for in-app help.

## Android setup options

On the receiving phone, open Pocket Server · Personal Cloud, check the selected drive name and tap Create Personal Cloud. On the sending phone, tap Scan QR for automatic backup, scan the private QR, select a readable folder and confirm Start backup. Keep both phones open on the same trusted Wi-Fi. Files are checked every 15 seconds for up to 30 minutes. Starting a new session can create duplicates.

**[Pocket Server 3.2](https://itspsr.github.io/bharatbox/phone.html)** · [Try Storage Hub](https://itspsr.github.io/bharatbox/pocket-demo.html) · Spare Android phone + compatible SD or USB drive. Transfer files over local Wi-Fi, upload folders from a browser, or copy new files [both ways on desktop](desktop/README.md). v2.0.0 preview · 30 minutes per session · 512 MiB per file.

Browser file access uses unencrypted HTTP. Anyone with the link on your network can read the entire selected Pocket inbox and upload files. Use trusted Wi-Fi only. Export before uninstalling. Hardware tests pending.


<a id="try-android-without-a-server"></a>

| Mode | Storage | When you leave |
| --- | --- | --- |
| **Try demo** | Phone memory, 12 MiB per file and 36 MiB total | **Exit demo** clears the workspace. Originals and saved downloads remain. |
| **Personal server** | Your server’s storage and account quota | Uploaded files remain after sign-out. |

Demo files never transfer to your server. **Files** uploads to the current folder. **Photos** saves to the root. [Android walkthrough](https://itspsr.github.io/bharatbox/android.html#practice) · [Mobile build guide](mobile/README.md)

## Photo library

[Try the gallery in your browser](https://itspsr.github.io/bharatbox/photos.html) · [Set up local face grouping](ai/README.md)

- **Browse** — Open thumbnails in Files. In Photos, search by year, filename or camera. Use arrow keys on a grid, or Previous and Next in the viewer.
- **Share previews** — Create an album, add photos, then invite a same-server account under **Partners** or make a 1, 7 or 30-day link. New photos also become visible. Remove partners and revoke links separately.
- **Share originals** — **Share original** offers a password and expiry. Recipients can download embedded metadata, including location.
- **People** — Import local matches with consent. Groups clear when you leave Photos. Review matches before sharing.

On the web, open Videos to stream and seek, or start a five-second slideshow from a photo. Duplicates lets you review each matching photo and move a copy to Trash.

## Collections

Open **Photos → Collections**. Recently saved sorts by upload date. Mark favourites in the viewer and browse videos or documents from Drive. Index photos for duplicates and vertical portraits. Selfies use filename hints. You can also label photos manually.

<table>
<tr><th>Desktop</th><th>Mobile web</th></tr>
<tr><td width="78%"><img src="docs/tour/collections.jpg" alt="BharatBox Collections with photo covers, counts and a personal album"></td><td width="22%"><img src="docs/tour/collections-mobile.jpg" alt="Two-column Collections on a phone"></td></tr>
</table>

| Drive previews | Photo viewer |
| --- | --- |
| ![Drive thumbnails](docs/tour/drive-grid.jpg) | ![Zoom, sharing and favourite controls](docs/tour/photo-viewer.jpg) |
| **Partner sharing** | **People** |
| ![Album sharing and expiry controls](docs/tour/sharing.jpg) | ![Imported group of sample photos](docs/tour/people.jpg) |

<details><summary>View the full photo timeline</summary>

![Photos by date](docs/tour/timeline.jpg)

</details>

[Timeline image](docs/tour/timeline.jpg) · [Interactive screenshot tour](https://itspsr.github.io/bharatbox/photos.html#tour)

*Chromium screenshots use synthetic sample photos and an example group. People requires a separate local model.*

[Quick start](#local-setup) · [Workspace guide](#workspace-guide) · [Architecture](#architecture) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Support](#donations)

## Features

![Share a photo album — Index photos, Create an album, Share a link](docs/guide-album.svg)

| Workspace | What you can do | Worth knowing |
| --- | --- | --- |
| **Drive** | Drag in files, resume uploads, search folders, restore versions and recover deleted items. | Set a password and expiry on a share link. Revoke it when you’re done. |
| **Photos** | Browse a timeline, inspect EXIF data, find duplicates and share albums. | Index for camera details and duplicates. Location links open OpenStreetMap. |
| **Notes** | Pin checklists, format paragraphs, tag entries and search your notes. | Open the workspace before going offline. Reconnect to sync edits. |
| **Reminders** | Set one-time, daily or weekly reminders and review your inbox. | External push delivery still needs a device test. |
| **Sheets** | Use formulas, multiple worksheets, bar charts and CSV or XLSX import and export. | Keep originals of complex Excel workbooks. |
| **Vault** | Encrypt files in your browser and unlock them with a passphrase or recovery key. | Up to 32 MiB per file. Store the recovery key separately. |



## Try the local demo

[Open the browser sandbox](https://itspsr.github.io/bharatbox/try.html) for sample tasks without Docker. Changes stay in memory and reset on reload or after 15 minutes. For the full backend, follow the steps below.

**Browser demo QA (16 Dec 2026):** An [external automated Chrome check](https://github.com/itspsr/bharatbox/issues/29#issuecomment-7770151170) reported that a Notes edit survived switching views and **Reset now** restored the original sample, including its Hindi text and formatting. This test did not cover server persistence or a physical Android device.


[Demo walkthrough](https://itspsr.github.io/bharatbox/demo.html) · Requires Git and Docker Compose 2.24.4 or newer. Use a fresh directory and reserve the project name `bharatbox-demo` for testing only.

```sh
git clone https://github.com/itspsr/bharatbox.git bharatbox-demo
cd bharatbox-demo
docker compose -p bharatbox-demo -f compose.yaml -f compose.demo.yaml up -d --build --wait
docker compose -p bharatbox-demo -f compose.yaml -f compose.demo.yaml exec web node scripts/demo.mjs
```

Open **http://localhost:8181** in a private browser window. The last command creates a unique non-admin account, enables TOTP, verifies login and logs out. Use the email and password printed in the terminal, then enter the current six-digit code. Allow up to one minute for the first usable code. Codes change every 30 seconds and each can be used once. The terminal displays codes for 15 minutes. This demonstrates the login flow with both factors shown together. Use sample files only.

Sign out, press Ctrl+C and run `docker compose -p bharatbox-demo -f compose.yaml -f compose.demo.yaml stop`. Stopping keeps the demo data and accounts. Rerunning the last command while the demo is running creates a new account.

### Try the demo server from Android

Use a dedicated test computer with a free HTTPS listener and a private Tailscale network limited to your devices. In the fresh demo clone, before running the two Compose commands above, run `tailscale serve --bg http://127.0.0.1:8181`. Check `tailscale serve status`. Set `DEMO_ORIGIN` in that clone’s local `.env` to the exact HTTPS origin shown, without a trailing slash. Keep the proxy private.

Open that HTTPS address on the computer, sign in with the terminal credentials and select **Security settings → Connect Android phone**. In the app, choose **Scan server QR**, confirm the address and enter the same credentials with the next unused code. Upload a sample PDF and check it in web Drive. Sign out on both devices and stop the stack. On a dedicated test proxy, disable the mapping with `tailscale serve --https=443 off`.

## Choose storage during setup

In the server folder, set `DEFAULT_QUOTA_GIB=100` in your local `.env` before starting Compose to allow 100 GiB per new account. The default is 1 GiB. Use a positive whole number. Changing this setting applies to new users after recreating the API. Administrators can change existing limits in **Storage quotas**. Allow room for versions, pending uploads and backups. Quotas do not allocate physical disk space. Maximum upload size is 10,000 × 8 MiB per file, subject to quota and storage capacity.

## External HDD setup

[Full install guide](https://itspsr.github.io/bharatbox/storage.html) · [TV slideshow](https://itspsr.github.io/bharatbox/tv.html) · [Desktop tests](https://github.com/itspsr/bharatbox/actions/workflows/desktop.yml)

| Host | Start | Limits |
|---|---|---|
| Android + powered USB | v2.0.0 preview → Pocket Server → Storage Hub → Create Personal Cloud | 30 minutes, trusted Wi-Fi only |
| Windows + HDD | Docker Desktop + Python 3.11 with Tk → Storage Hub.cmd | Dedicated server, local access |
| Mac + HDD | Docker Desktop + Python 3.11 with Tk → `python3 desktop/server.py` | Keep Mac awake and drive mounted |

The desktop preview uses a separate project per drive. Docker stores account data locally. Use an encrypted volume for live files. Optional GnuPG snapshots pause the server and require a separate recovery key. Test hardware and restore before relying on it.

## Local setup

With Docker Desktop running, extract the [server ZIP](https://github.com/itspsr/bharatbox/archive/refs/heads/main.zip) and open **Start BharatBox.cmd** on Windows or **Start BharatBox.command** on macOS. Both build the server and open localhost after startup. [Old phone hosting checks](https://itspsr.github.io/bharatbox/server.html#old-phone) · [Automatic offline face grouping](ai/README.md)


![Connect your phone — Start the server, Set up HTTPS, Scan the QR code](docs/guide-phone.svg)

**Laptop or desktop = server. Phone = client.** Keep the computer awake and connected while using the app. Android and iOS do not run this Docker stack directly. A phone can manage an existing server through an SSH client or use the web workspace in a browser.

- **Windows** — Install Git for Windows and Docker Desktop with the WSL 2 backend. Start Docker Desktop and use PowerShell.
- **macOS** — Install Git and Docker Desktop. Start Docker and open Terminal.
- **Linux** — Install Git, Docker Engine and the Compose plugin. Start Docker and check `docker compose version`.

[Docker installation](https://docs.docker.com/get-started/get-docker/) · [Git downloads](https://git-scm.com/downloads) · [Phone setup](https://itspsr.github.io/bharatbox/server.html)

From your terminal, run

```sh
git clone https://github.com/itspsr/bharatbox.git
cd bharatbox
docker compose up -d --build --wait
```

Open [localhost:8080](http://localhost:8080) and create an account. Use `docker compose ps` to check health. Stop with `docker compose stop` and restart with `docker compose start` from the same directory. Compose generates credentials in named volumes. Include those volumes in your backups.

### Connect a phone to your computer

1. Install [Tailscale](https://tailscale.com/download) on both devices and join the same private network. Use a trusted network with access limited to your devices. Skip this step if you already have a trusted HTTPS reverse proxy.
2. On the server run `tailscale serve --bg http://127.0.0.1:8080`. Follow the HTTPS setup prompt if shown. Run `tailscale serve status` to find your HTTPS URL. See [Serve instructions](https://tailscale.com/docs/reference/tailscale-cli/serve). Keep port 8080 on loopback.
3. In the repository root, create or edit the local `.env` file. Set `PUBLIC_ORIGIN` to the actual HTTPS URL without a trailing slash, for example `PUBLIC_ORIGIN=https://laptop.example.ts.net`. Preserve other settings. Run `docker compose up -d --build --wait` again. Use the HTTPS address on both devices from now on.
4. On the computer sign in and open **Security settings → Connect Android phone**. On the phone install the [Android test APK](https://itspsr.github.io/bharatbox/android.html), enroll biometrics and choose **Scan server QR**. Allow camera access, compare the addresses and tap **Use server**. Sign in with your account. The QR carries only the server origin. Manual entry also works.
5. Select a sample photo, keep the app open and verify it in Files. On iPhone, open the same HTTPS URL in Safari. No iOS store build is available.

If the phone cannot connect, open the HTTPS address on the phone first. Check the laptop is awake, Docker is running and both devices are online. The project website and phone localhost are not your server.

### First test

Use a test account to create a private folder and upload a sample file. Sign out and back in to check that you can retrieve it.

Try **Version history** next. Upload a revised copy, restore the first version and download it to confirm the contents.

## Workspace guide

<details>
<summary>Show detailed instructions for all six tools</summary>

Choose a guide to see the steps and limits for each tool.

<details>
<summary><strong>Drive · Resumable uploads, versions and private file sharing</strong></summary>

- Open Security settings to enroll an authenticator app, save your single-use recovery codes, or revoke a session.
- Create a folder from Drive and open it to upload into that folder. Use the file picker or drag in a file.
- After an interruption, select the original file under its pending upload entry. BharatBox checks the previously received parts before sending the remaining ones.
- Select a filename to download it. Cancel a pending upload to release its reserved quota. The cleanup worker expires idle uploads after 24 hours.
- Use a file or folder’s actions to rename, move, or send it to Trash. Restore a trashed item to its original folder or choose another destination.
- Open **Version history** to upload a replacement, download an earlier version, or make it current again. Retained versions count toward the account quota.
- For public sharing, choose **Share**, set an optional password and expiry, then copy the generated link. Revoke the link from the same dialog.
- Use **Preview** for supported text and raster images. Other files can be downloaded.

</details>

<details>
<summary><strong>Notes and Reminders · Offline sync and repeating tasks</strong></summary>

Open **Notes** to write paragraphs, add checklist items, apply bold or italic formatting, tag notes, and pin favorites. Search matches notes and tags. Once the workspace is open, you can continue editing offline. Reconnect with the same account to sync pending changes. When another device edits the same note, compare the two versions and choose which one to keep.

Open **Reminders** to set a due date in your device’s local time. Choose once, daily, or weekly. Repeats use fixed elapsed intervals, so local clock time can shift across daylight saving changes. Completing a repeat pauses the series. The inbox lists the most recent 100 occurrences. Browser notifications are optional.

</details>

<details>
<summary><strong>Sheets · Formulas, CSV and Excel workbooks</strong></summary>

Open **Sheets**, name your workbook and use the plus button to add tabs. Try `=SUM(A1:A5)`. Save before switching views. Reopen from the workbook list. **Chart A/B** uses up to 100 labels and numeric values from columns A and B. Click again to hide it.

CSV exports the active sheet with formula escaping. XLSX transfers basic values and formulas across tabs. Styling, macros, embedded charts and complex types can be lost. Keep originals and import only trusted workbooks. Imports are limited to 2 MB and 50,000 populated cells. API requests are capped at 2 MiB.

</details>

<details>
<summary><strong>Photos · Albums, duplicate detection and phone backup</strong></summary>

Upload JPEG, PNG, GIF or WebP images to Files, then open **Photos**. Index images to read available EXIF metadata and find byte-identical duplicates. The limit is 32 MiB and 50 megapixels per image. Opening a map link sends those coordinates to OpenStreetMap. Shared albums expose preview images to anyone with the link.

The [Flutter companion](mobile/README.md) supports manual file and photo uploads. Keep it open during transfer. Physical device validation is pending.

</details>

<details>
<summary><strong>Vault · Client-side encryption and recovery</strong></summary>

Open **Vault**, download a recovery key and store it separately. Select that key, choose a file up to 32 MiB and enter a unique passphrase twice. The browser encrypts the file before uploading it to Files. To recover it, download the .bbvault file, then open Vault and choose either decryption method. Losing both credentials makes recovery impossible. Ordinary Drive files are outside Vault.

[Optional local photo analysis](ai/README.md) runs separately and requires your own models.

</details>

</details>

## Mobile and language support

The [Flutter app](mobile/README.md) supports folder browsing, multi-file uploads, folder search, a photo grid and streaming downloads on Android 10+ (32 MiB limit on older Android). Android v2.0.0 preview includes opt-in folder backup, extracted Takeout media import and temporary video previews. Keep the app open for manual transfers. Physical-device testing is pending.

Choose **हिन्दी** for sign-in, navigation and common Drive actions. Detailed editors still use English. The web app follows your system’s light or dark theme.

## Architecture

![Web and Flutter clients connect to the NestJS API, which uses PostgreSQL, MinIO or S3, and Redis with BullMQ.](docs/stack.svg)

Next.js and Tailwind serve the web UI and proxy same-origin API requests to NestJS. PostgreSQL stores account, session, upload, and quota records. MinIO stores private objects. Compose keeps the data services and API on a private network. The web app binds to loopback by default.

See the [deployment architecture](docs/architecture.md) for volume and upgrade details. The [API documentation](http://localhost:8080/api/docs) is available when BharatBox is running. See [project status](STATUS.md), [decisions](DECISIONS.md), [bugs](BUGS.md), and [blockers](BLOCKERS.md).

## Security and administration

![Protect your Vault files — 32 MiB per file, Encrypt in browser, Store key separately](docs/guide-vault.svg)

Enable TOTP two-factor authentication under **Security settings**. Save the single-use recovery codes and review active sessions. Use **Load latest activity** to inspect the last 100 account changes, including automated updates. Activity records contain categories and timestamps and exclude document text and session tokens.

[Security policy](SECURITY.md) · [Encrypted backup and restore](docs/backup.md) · [Deployment notes](docs/architecture.md)

<details>
<summary><strong>Grant admin access and manage storage quotas</strong></summary>

Create the account in the web app. Then run this command on the Docker host with the account’s email address.

```sh
docker compose exec api bharatbox-api node dist/admin-cli.js grant admin@example.com
```

Admin access lets the operator review per-user usage and change storage limits from the web app.

</details>

## [Phases 8–13](https://itspsr.github.io/bharatbox/roadmap.html#phases)

[Android device checks](mobile/README.md) · [Join the beta](https://itspsr.github.io/bharatbox/test.html) · [Desktop snapshots](desktop/README.md) · [Pocket Server](https://itspsr.github.io/bharatbox/phone.html) · [Family album AI](ai/README.md) · [Stable release checklist](https://github.com/itspsr/bharatbox/issues/33)

## Development and testing

Install Node.js 24 and run the following checks from the repository root.

```sh
npm ci
npm ci --prefix sheets
npm run lint
npm run build
npm test
```

With Compose running, run `node --test tests/*.integration.mjs`. Install Python Playwright and Chromium to run `python tests/browser.py`.

[Contributing guide](CONTRIBUTING.md) · [Good first issues](https://github.com/itspsr/bharatbox/labels/good%20first%20issue) · [Report an issue](https://github.com/itspsr/bharatbox/issues) · [AGPL-3.0-only license](LICENSE)

## Donations

<img src="docs/box.gif" width="90" align="right" alt="Animated BharatBox logo">

If BharatBox helps you, you can support development with an optional Bitcoin donation.

`bc1qgragphxhay3882rktetftvtkwejewskmaxtj64`

<img src="docs/bitcoin-qr.jpg" alt="Bitcoin donation QR code" width="224">

[Copy the Bitcoin address on the website](https://itspsr.github.io/bharatbox/#support)
