# BharatBox

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/site/assets/social-night.jpg">
  <img src="docs/site/assets/social-en.jpg" width="100%" alt="BharatBox">
</picture>

</div>

Back up family photos and files to a spare laptop and hard drive over home Wi-Fi. BharatBox is open source and has no monthly software fee.

**[Try the photo demo](https://bharatbox.cloud/try.html)** · **[Download](#downloads)** · [Setup](#five-minute-setup)

[English](README.md) · [हिन्दी](README.hi.md) · [Hinglish](README.hinglish.md)

> **v3.0.0-beta.1 · Development Preview**  
> Hardware testing is still in progress. Keep an independent second backup.

[![Release](https://img.shields.io/github/v/release/itspsr/bharatbox?include_prereleases)](https://github.com/itspsr/bharatbox/releases) [![CI](https://img.shields.io/github/actions/workflow/status/itspsr/bharatbox/ci.yml)](https://github.com/itspsr/bharatbox/actions) [![License](https://img.shields.io/github/license/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/blob/main/LICENSE)

## Run the full workspace

[Clone BharatBox and install Docker Compose](docs/INSTALL.md#full-workspace), then start the workspace and check the local server.

![Animated Docker setup showing the BharatBox startup command and local health check](docs/site/assets/bharatbox-docker.gif)

## Connect your phone

![BharatBox pairing screen with the Show QR button and network selector](docs/site/assets/show-qr.gif)

On your computer, select **Show QR**. Scan the code with BharatBox on your phone. Share the invitation only with the intended sender.

**Looking for 50 beta testers.** Can you mark a photo as a favourite and find it again? [Try the two-minute demo](https://bharatbox.cloud/try.html) with sample photos, then [tell me where you got stuck](https://github.com/itspsr/bharatbox/issues/115). No signup to try it. GitHub login required to comment.

## Turn a spare Android phone into a Pocket Server

**[Download Android v3.1.0-beta.4 APK](https://github.com/itspsr/bharatbox/releases/download/v3.1.0-beta.4/BharatBox-v3.1.0-beta.4-debug.apk)** · [Build and tests](https://github.com/itspsr/bharatbox/actions/runs/52757850149) · Debug build 25. Physical phone testing pending. Back up local files before switching builds.

1. On the spare phone, open **Pocket Server** and check the destination drive. Use a healthy battery and keep the phone ventilated. Never use a swollen or damaged battery.
2. Expand **Optional browser and background access**. Pick **Browser dashboard** for read-only monitoring or **Browser file access** for the Storage Hub. Tap **Create Personal Cloud**.
3. Open the full URL on another device on the same trusted Wi-Fi. Try one photo first. Stop the receiver and check the saved copy before removing any originals.

The dashboard shows transfer progress, battery level and temperature, available RAM and free drive space. CPU and network rates cover BharatBox only. CPU is relative to one core. A dash means a reading is missing or warming up. Storage Hub also supports folder uploads, downloads and playback of browser-compatible MP4 and WebM files (512 MiB upload limit per file).

**Keep the link private.** Local HTTP is unencrypted. Anyone with the file access link can read the selected inbox and upload to it. Stop the session when finished. Browser sessions expire after 30 minutes. Keep a separate backup because uninstalling clears app folders.

### Host one HTML page

Choose **Host a local website**, select a trusted, self-contained HTML file (up to 4 MiB) and tap **Create Personal Cloud**. Open the displayed HTTP link on your LAN. This mode serves a read-only snapshot with inline CSS and JavaScript. It blocks network resources and form submissions. Stop and restart to publish edits.

### BharatBox Server Console

Android beta.4 includes BharatBox's own **Server Console** inside Pocket Server. Nothing extra to install.

- **Overview** — live battery, temperature, RAM, storage, CPU and network readings, server readiness, and a short activity log.
- **Services** — a searchable library of everything built into BharatBox: Personal Cloud receiver, automatic backup, browser dashboard, browser file access, local website hosting, Pocket inbox, verified second copy and background receiver.
- **Settings** — console theme (system, light, dark or OLED black), language (English, Hindi or Bengali), access and safety notes, storage drives, vitals refresh rate and the activity log. Choices are saved on the phone.

## Project overview

[Website](https://bharatbox.cloud/) · [Download](https://github.com/itspsr/bharatbox/releases/tag/v3.0.0-beta.1) · [Docs](docs/INSTALL.md) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md)

**Platforms and hosting**

[![Beta platforms](https://img.shields.io/badge/Beta-Android%20%C2%B7%20Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-08634B)](https://bharatbox.cloud/download.html)  
[![Self-hosted](https://img.shields.io/badge/Self--Hosted-Yes-08634B)](docs/INSTALL.md) [![Open source AGPL-3.0](https://img.shields.io/badge/Open%20Source-AGPL--3.0-08634B)](LICENSE) [![Your hardware](https://img.shields.io/badge/Storage-Your%20Hardware-08634B)](docs/PENDRIVE.md)  
[![No subscription required](https://img.shields.io/badge/Subscription-Not%20Required-08634B)](#faq) [![Made in India](https://img.shields.io/badge/Made%20in-India-FF9933)](https://bharatbox.cloud/)

**Repository activity**

[![Downloads](https://img.shields.io/github/downloads/itspsr/bharatbox/total)](https://github.com/itspsr/bharatbox/releases) [![Stars](https://img.shields.io/github/stars/itspsr/bharatbox)](https://github.com/itspsr/bharatbox) [![Forks](https://img.shields.io/github/forks/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/forks)  
[![Contributors](https://img.shields.io/github/contributors/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/graphs/contributors) [![Open issues](https://img.shields.io/github/issues/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/issues) [![Open pull requests](https://img.shields.io/github/issues-pr/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/pulls)  
[![Last commit](https://img.shields.io/github/last-commit/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/commits/main) [![Repo size](https://img.shields.io/github/repo-size/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/tree/main) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/itspsr/bharatbox/badge)](https://scorecard.dev/viewer/?uri=github.com/itspsr/bharatbox)

**DevShelf**

[![Featured on DevShelf](https://img.shields.io/badge/DevShelf-Featured-08634B)](https://devshelf.ritualdev.in/tools/bharatbox-web.html) [![DevShelf Verified Free](https://img.shields.io/badge/DevShelf-Verified%20Free-08634B)](https://devshelf.ritualdev.in/tools/bharatbox-web.html)  
[![Context Footprint: ~120 tok](https://img.shields.io/badge/Context-~120%20tok-08634B)](https://devshelf.ritualdev.in/tools/bharatbox-web.html) [![Zero-Leak Verified (9/10)](https://img.shields.io/badge/Zero--Leak-9%2F10-08634B)](https://devshelf.ritualdev.in/tools/bharatbox-web.html)

**Technology**

[![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)](docs/INSTALL.md) [![Next.js](https://img.shields.io/badge/Next.js-black?logo=nextdotjs&logoColor=white)](package.json) [![Flutter](https://img.shields.io/badge/Flutter-02569B?logo=flutter&logoColor=white)](mobile/pubspec.yaml)  
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](package.json) [![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](package.json) [![Redis](https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white)](package.json)

<div id="why"></div>

## Why BharatBox?

- Choose where your files live.
- Reuse a spare computer and drive.
- Start with a single test photo before moving a library.

<div id="tools"></div>

## Features

- **Drive, Photos, Notes and Reminders** are in beta on the home network.
- **Vault and Sheets** are in beta. Keep separate backups of large files and collaborative edits.
- **Study Hub** is available. [Read the guide](docs/STUDY_HUB.md)
- **Android, USB and Raspberry Pi** still need physical testing.

## Ready for AI agents (MCP)

[![itspsr/bharatbox MCP server](https://glama.ai/mcp/servers/itspsr/bharatbox/badges/score.svg)](https://glama.ai/mcp/servers/itspsr/bharatbox)

Your personal cloud, ready for AI agents. BharatBox ships a local [Model Context Protocol](https://modelcontextprotocol.io) server in [`mcp/`](mcp/README.md) so a trusted AI agent on your own computer can search your Drive, photos, notes, reminders and sheets — while the files stay on your home server, not in someone else's cloud. It opens no listening port and needs no model API key.

Six read-only tools are enabled by default:

| Tool | What the agent can see |
| --- | --- |
| `search_drive` | File and folder names, IDs, types and sizes |
| `storage_usage` | Used and allowed bytes |
| `list_photos` | Photo names, IDs, sizes and capture dates — no coordinates, no images |
| `search_notes` | Note titles, IDs, tags and dates — no note bodies |
| `list_reminders` | Reminder titles, due dates and completion |
| `list_sheets` | Workbook titles and dates — no cell contents |

Two tools are opt-in by environment variable: `read_note` (`BHARATBOX_NOTE_TEXT=1`) and `create_reminder` (`BHARATBOX_CREATE_REMINDERS=1`). There are no download, Vault-decryption or delete tools.

With the full BharatBox server running and Node.js 22+, connect in one command from the repository root:

```sh
npm --prefix mcp run setup
```

Then add the server to your MCP client's configuration and ask things like "How much storage am I using?" or "Find Drive items matching invoice."

Honest limits: this is a preview that ships in the repository — it is not published on npm yet. It works with the full server workspace only; the Android Pocket Server and the public browser demo do not provide this API. Only connect trusted agents: a hosted model may receive everything the tools return. BharatBox is beta software, so keep an independent second backup. Full setup, Docker option and security notes: [`mcp/README.md`](mcp/README.md) · [bharatbox.cloud/mcp.html](https://bharatbox.cloud/mcp.html)

## Gallery

[Vault preview](docs/site/assets/locker.webp) · [Sheets preview](docs/site/assets/collaborate.webp) · [Watch two Sheets sessions](docs/site/assets/sheets.gif)

<details>
<summary>Backup and restore recordings</summary>

3.0 in testing · Desktop recordings with a simulated drive and sample documents.

![Backup Drive](docs/site/assets/drive-setup.gif)

![Restore selected files](docs/site/assets/select-restore.gif)

</details>

<details>
<summary>Photos, Vault and Sheets illustrations</summary>

![Photos illustration](docs/site/assets/photos.webp)

![Vault illustration](docs/site/assets/vault.webp)

![Sheets illustration](docs/site/assets/sheets.webp)

</details>

<div id="get"></div>

## Downloads

**Android Pocket Server · v3.1.0-beta.4 · Build 25**  
[Download Android APK](https://github.com/itspsr/bharatbox/releases/download/v3.1.0-beta.4/BharatBox-v3.1.0-beta.4-debug.apk) · [Release notes](https://github.com/itspsr/bharatbox/releases/tag/v3.1.0-beta.4) · [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.1.0-beta.4/SHA256SUMS)

Android only · Pocket Server debug preview. Back up app files before switching builds.

**v3.0.0-beta.1 · Development Preview** · [Release](https://github.com/itspsr/bharatbox/releases/tag/v3.0.0-beta.1) · [SBOM](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/sbom.json)

Try one sample photo first. Use a separate backup and keep your original files.

**Android · v3.0.0-beta.1 debug**  
[APK](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-debug.apk) · [AAB](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-debug.aab) · [Guide](docs/INSTALL.md) · [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS)

**iOS · unsigned archive**  
[XCArchive](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-unsigned.xcarchive.zip) · [Guide](docs/IOS_SIDELOAD.md) · [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS)

**macOS DMG · unnotarized**  
[DMG](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-universal-unnotarized.dmg) · [Guide](docs/MACOS_GATEKEEPER.md) · [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS)

**Windows EXE / ZIP**  
[EXE](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-portable.exe) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-windows-portable.zip) · [Guide](docs/INSTALL.md) · [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS)

**Linux DEB / ZIP / AppImage**  
[DEB](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-amd64.deb) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-linux-x64-portable.zip) · [AppImage](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-x86_64.AppImage) · [Guide](docs/INSTALL.md) · [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS)

**Docker v2.3.0**  
[Guide](docs/INSTALL.md) · [SHA-256](docs/DOWNLOADS.md#container-digest)

**Railway one-click deploy (beta)**  
[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/bharatbox)

BharatBox itself is free; Railway is paid hosting after its trial. Self-hosting on your own laptop or home server stays ₹0. Keep a separate backup — this is beta software.

**Pendrive**  
[Guide](docs/PENDRIVE.md) · [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS)

**Pi v2.3.0 · [Guide](docs/PI.md)**  
[ARM64 · Untested](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-pi-arm64-untested.img.xz) · [SHA-256](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS)

<div id="setup"></div>

## Five-minute setup

1. Start the server using the [install guide](docs/INSTALL.md).
2. Connect both devices to the same Wi-Fi. Scan the computer’s pairing QR on your phone.
3. Send a test photo and open the copy on the computer. Keep the original.

## Guides

[Remote access](docs/REMOTE_ACCESS.md) · [Backup & restore](docs/BACKUP.md) · [Pendrive](docs/PENDRIVE.md) · [Hotspot](docs/HOTSPOT_MODE.md) · [Family accounts](docs/FAMILY.md)

[Compare cloud alternatives](https://bharatbox.cloud/alternatives/) · [Home server guides](https://bharatbox.cloud/guides/) · [Family and study use cases](https://bharatbox.cloud/use-cases/) · [Google Photos migration](https://bharatbox.cloud/guides/google-photos-to-self-hosted-migration.html) · [हिन्दी](https://bharatbox.cloud/guides/old-laptop-ko-cloud-banaye.html)

## Comparison

| Service | Main use |
| --- | --- |
| BharatBox | Family library on your hardware |
| Google Drive / Photos | Cloud files and photos |
| iCloud | Apple device sync |
| DigiLocker | Issued documents |

## What’s new in v3.0

Portable now takes a database snapshot before a metadata upgrade. The homepage opens in English with Hindi and Hinglish options. [Roadmap](ROADMAP.md)

### Known limitations

Account support differs between editions. Interrupted decryption may restart. Keep a separate copy and test recovery before relying on unattended backups.

## FAQ

<details>
<summary>Does ₹0 cover storage?</summary>

You provide storage, electricity and a backup drive. The software has no subscription.

</details>

## Community and support

[![PRs welcome](https://img.shields.io/badge/PRs-Welcome-brightgreen)](CONTRIBUTING.md) [![Beta testers wanted](https://img.shields.io/badge/Beta%20Testers-Wanted-blue)](https://github.com/itspsr/bharatbox/issues/115)

[Contribute](CONTRIBUTING.md) · [Good first issues](https://github.com/itspsr/bharatbox/labels/good%20first%20issue) · [Support](https://github.com/itspsr/bharatbox/issues) · [Family trials](marketing/FAMILIES.md) · [FOSS United](https://fossunited.org/)

[Try the demo](https://bharatbox.cloud/try.html) · [Indie Hackers](https://www.indiehackers.com/product/bharatbox)

## Contributors

- [@Phantom6Paradise7](https://github.com/Phantom6Paradise7) wrote a [beginner recovery drill](https://github.com/itspsr/bharatbox/pull/103) showing how to back up a test image, restore it to a separate folder, and compare both copies byte for byte.
- [@Divyanshgupta2580](https://github.com/Divyanshgupta2580) added a [desktop restore regression test](https://github.com/itspsr/bharatbox/pull/87) that checks files stay inside the selected folder.
- [@suirindo](https://github.com/suirindo) proposed a [Sheets CSV regression test](https://github.com/itspsr/bharatbox/pull/22) that checks whether Hindi text and quoted fields survive export and reimport.
- [@rishav-raj-genx](https://github.com/rishav-raj-genx) documented [Android setup options](https://github.com/itspsr/bharatbox/pull/21), comparing the on-device demo with a personal server.
- [@Lz020316](https://github.com/Lz020316) (Brian Lee) beta-tested the photo demo on macOS and suggested clearer empty-Favourites hint wording in [Discussion #122](https://github.com/itspsr/bharatbox/discussions/122).

[See all contributors](https://github.com/itspsr/bharatbox/graphs/contributors)

## Support BharatBox

All features are free. To support development, tap the button or scan the QR code.

[![GitHub Sponsors](https://img.shields.io/badge/Sponsor-EA4AAA?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/itspsr) [![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=black)](https://www.buymeacoffee.com/Bharatboxcloud) [![Ko-fi](https://img.shields.io/badge/Ko--fi-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/bharatboxcloud)

[<img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60">](https://www.buymeacoffee.com/Bharatboxcloud)

[<img src="docs/ko-fi-button.svg" alt="Support on Ko-fi" width="217" height="60">](https://ko-fi.com/bharatboxcloud)

<details>
<summary>Show donation QR codes</summary>

[<img src="docs/buy-me-a-coffee-qr.png" alt="BharatBox · Buy Me a Coffee QR" width="210" height="210">](https://www.buymeacoffee.com/Bharatboxcloud)

[<img src="docs/ko-fi-qr.png" alt="BharatBox · Ko-fi QR" width="205" height="205">](https://ko-fi.com/bharatboxcloud)

</details>

[Bitcoin](https://bharatbox.cloud/#support)

## Security

[OpenSSF Scorecard](https://github.com/itspsr/bharatbox/actions/workflows/scorecard.yml) checks repository practices. [CodeQL](https://github.com/itspsr/bharatbox/actions/workflows/codeql.yml) analyzes JavaScript, TypeScript, Python and GitHub Actions workflows. [API unit coverage](https://github.com/itspsr/bharatbox/actions/workflows/quality.yml) measures API TypeScript files loaded by the root unit tests. Download the `api-unit-lcov` artifact from a run for the report. These checks do not certify the security of stored files.

Follow the [security policy](SECURITY.md) to [report a vulnerability privately](https://github.com/itspsr/bharatbox/security/advisories/new).

## License

[AGPL-3.0](LICENSE) · [Art & recordings](ASSETS_LICENSES.md) · BharatBox · Made in India
