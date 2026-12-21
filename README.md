# BharatBox · v2.3.0 Family Cloud Reliability · Beta

[हिन्दी](README.hi.md)

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/social.png">
  <img src="docs/social.png" width="690" alt="BharatBox · Family photos and a private locker">
</picture>

**Your family photos and locker on your own computer. ₹0/month for software.**

</div>

[![Release](https://img.shields.io/github/v/release/itspsr/bharatbox?include_prereleases)](https://github.com/itspsr/bharatbox/releases) [![Downloads](https://img.shields.io/github/downloads/itspsr/bharatbox/total)](https://github.com/itspsr/bharatbox/releases) [![Stars](https://img.shields.io/github/stars/itspsr/bharatbox)](https://github.com/itspsr/bharatbox) [![CI](https://img.shields.io/github/actions/workflow/status/itspsr/bharatbox/ci.yml)](https://github.com/itspsr/bharatbox/actions) [![License](https://img.shields.io/github/license/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/blob/main/LICENSE) [![Beta platforms](https://img.shields.io/badge/Beta-Android%20%C2%B7%20Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-08634B)](https://itspsr.github.io/bharatbox/download.html)

**[Try the live demo without an account](https://itspsr.github.io/bharatbox/try.html)** · [Website](https://itspsr.github.io/bharatbox/) · [Download](https://github.com/itspsr/bharatbox/releases) · [Docs](docs/INSTALL.md) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md)

Turn a spare laptop and hard disk into a family photo library. Try one photo over home Wi-Fi and open the saved copy before moving your collection.

[![BharatBox preview](docs/tour-preview.gif)](https://itspsr.github.io/bharatbox/try.html)

[30-second tour](docs/tour.mp4) · [Still screenshot](docs/tour/workspace-small.webp)

<details>
<summary>Contents</summary>

[Features](#features) · [Gallery](#gallery) · [Download](#download) · [Quick start](#quick-start) · [FAQ](#faq)

</details>

## Kyun BharatBox?

- No monthly software bill. Storage and electricity cost extra.
- Choose where the originals live.
- Reuse a spare computer.
- Hinglish pairing instructions.
- Keep reminders and family lists with your files.

## Features

| Feature | Status | Notes |
| --- | --- | --- |
| Drive, Photos, Notes, Reminders, Sheets, Vault | Available | Full server with Docker Compose |
| Portable 2.3 | Beta | Separate storage, basic tools, 24-cell sheet |
| Photo Drop | Beta | Keep the matching phone app open |
| Vault | Beta | Up to 4 GiB on desktop, large files need spare space |
| Live Sheets | Beta | Edit with a second browser. Keep offline tabs open until reconnected. |
| Backup Drive / USB | Untested | Separate companion tools. Physical testing pending. |
| Android | Beta | Scheduled folders require the full server. |
| Pi image | Untested | Boot tests pending. |

## Gallery

| Live Sheets · Desktop | Photo Drop · Desktop |
| --- | --- |
| ![Shared sample budget](docs/tour/live-sheet-22.png) | ![Phone setup in Hindi](docs/tour/pairing-22.png) |

| Notes | Reminders |
| --- | --- |
| ![Notes editor](docs/tour/notes.webp) | ![Family reminders](docs/tour/reminders.webp) |
| ![Sheet editor](docs/tour/sheets.webp) | ![Vault](docs/tour/vault.webp) |

![Backup Drive · 2.3](docs/tour/backup-23.png)

## Download

Use only files listed under the same release as SHA256SUMS. A preview may have fewer packages.

| Platform | Install | SHA-256 |
| --- | --- | --- |
| Android · debug | [APK](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-debug.apk) · [AAB](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-debug.aab) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| iOS · developer archive | [XCArchive](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-unsigned.xcarchive.zip) · [Guide](docs/IOS_SIDELOAD.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| macOS DMG | [DMG](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-universal.dmg) · [Guide](docs/MACOS_GATEKEEPER.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| Windows EXE / ZIP | [EXE](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-portable.exe) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-windows-portable.zip) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| Linux DEB / ZIP / AppImage | [DEB](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-amd64.deb) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-linux-x64-portable.zip) · [AppImage](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-x86_64.AppImage) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| Docker | [Guide](docs/INSTALL.md) | [SHA-256](docs/DOWNLOADS.md#container-digest) |
| Pendrive | [Guide](docs/PENDRIVE.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |
| Pi · [Guide](docs/PI.md) | [ARM64 · Untested](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-pi-arm64-untested.img.xz) | [SHA-256](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |

## Quick start

**Five minutes is a target for Portable 2.3.**

1. Start BharatBox in a writable folder. Laptop par app kholo.
2. Tap QR dikhao. Same Wi-Fi par BharatBox 2.3 app mein Scan server QR chuno.
3. Send one photo. Computer par refresh karke copy kholo aur sharing band karo.

## Remote access

Start with a private connection. [Remote access](docs/REMOTE_ACCESS.md)

## Backup

Restore a sample from a separate disk first. [Backup](docs/BACKUP.md)

## Pendrive

Stop the app before ejecting. [Plug and play](docs/PENDRIVE.md)

## Hotspot

[Router nahi hai?](docs/HOTSPOT_MODE.md)

## Comparison

Looking for a self-hosted alternative to Google Drive or Google Photos? Explore the demo with temporary sample data. Try Portable for a first photo transfer, or [install the Docker server](docs/INSTALL.md) for all six apps and the optional [MCP preview](mcp/README.md). Portable and Docker keep separate libraries.

| BharatBox | Google Drive / Photos | iCloud | DigiLocker |
| --- | --- | --- | --- |
| Home hardware | Google cloud | Apple device sync | Issued documents |

## What's new in v2.3

Resume large Vault encryption, restore a named Sheets checkpoint, or preview a backup by date and recover selected files. On Android, scheduled transfers now back off after errors.

## Roadmap

[2.3 milestones](ROADMAP.md) · [Known limitations](docs/KNOWN_ISSUES.md)

### Known limitations

Portable and the full server have separate libraries. Keep your originals.

Keep originals until recovery succeeds. Use the same browser, original file and credentials to resume large Vault encryption. Allow double the file size in temporary space. Decryption starts over. New large files need v2.3 or later. Some controls still use English. Remote sharing and physical devices need testing.

## FAQ

<details>
<summary>Can I try it first?</summary>

[Sample workspace](https://itspsr.github.io/bharatbox/try.html) · [Study Hub](docs/STUDY_HUB.md)

</details>

<details>
<summary>Can I unplug the drive during a transfer?</summary>

Wait for the copy to finish, stop the app and eject through your operating system.

</details>

## Contributing

[Good first issues](https://github.com/itspsr/bharatbox/issues?q=is%3Aopen+label%3A%22good+first+issue%22) · [FOSS United](https://fossunited.org/) · [Community](https://github.com/itspsr/bharatbox/discussions/34) · [Support](https://itspsr.github.io/bharatbox/#support) · [Family trials](marketing/FAMILIES.md)

## Contributors

- [@Phantom6Paradise7](https://github.com/Phantom6Paradise7) wrote a [beginner recovery drill](https://github.com/itspsr/bharatbox/pull/103) showing how to back up a test image, restore it to a separate folder, and compare both copies byte for byte.
- [@Divyanshgupta2580](https://github.com/Divyanshgupta2580) added a [desktop restore regression test](https://github.com/itspsr/bharatbox/pull/87) that checks files stay inside the selected folder.
- [@suirindo](https://github.com/suirindo) proposed a [Sheets CSV regression test](https://github.com/itspsr/bharatbox/pull/22) that checks whether Hindi text and quoted fields survive export and reimport.
- [@rishav-raj-genx](https://github.com/rishav-raj-genx) documented [Android setup options](https://github.com/itspsr/bharatbox/pull/21), comparing the on-device demo with a personal server.

[See all contributors](https://github.com/itspsr/bharatbox/graphs/contributors)

## Support BharatBox

All features are free. To support development, tap the button or scan the QR code.

**[Sponsor @itspsr on GitHub](https://github.com/sponsors/itspsr)**

<a href="https://www.buymeacoffee.com/Bharatboxcloud"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a>

<a href="https://www.buymeacoffee.com/Bharatboxcloud"><img src="docs/buy-me-a-coffee-qr.png" alt="BharatBox · Buy Me a Coffee QR" width="210" height="210"></a>

<a href="https://ko-fi.com/bharatboxcloud"><img src="docs/ko-fi-button.svg" alt="Support on Ko-fi" width="217" height="60"></a>

<a href="https://ko-fi.com/bharatboxcloud"><img src="docs/ko-fi-qr.png" alt="BharatBox · Ko-fi QR" width="205" height="205"></a>

[Bitcoin](https://itspsr.github.io/bharatbox/#support)

## Security

[Report security issues privately through GitHub](SECURITY.md).

## License

[AGPL-3.0](LICENSE) · Thanks to the open-source contributors and families testing BharatBox.

[Made in India · BharatBox](https://itspsr.github.io/bharatbox/)
