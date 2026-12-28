# BharatBox · v3.0.0-beta.1 · Development Preview

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/site/assets/social-hinglish.jpg">
  <img src="docs/site/assets/social-hinglish.jpg" width="880" alt="BharatBox">
</picture>

</div>

[![Release](https://img.shields.io/github/v/release/itspsr/bharatbox?include_prereleases)](https://github.com/itspsr/bharatbox/releases) [![Downloads](https://img.shields.io/github/downloads/itspsr/bharatbox/total)](https://github.com/itspsr/bharatbox/releases) [![Stars](https://img.shields.io/github/stars/itspsr/bharatbox)](https://github.com/itspsr/bharatbox) [![CI](https://img.shields.io/github/actions/workflow/status/itspsr/bharatbox/ci.yml)](https://github.com/itspsr/bharatbox/actions) [![License](https://img.shields.io/github/license/itspsr/bharatbox)](https://github.com/itspsr/bharatbox/blob/main/LICENSE) [![Beta platforms](https://img.shields.io/badge/Beta-Android%20%C2%B7%20Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-08634B)](https://bharatbox.cloud/download.html)

[Website](https://bharatbox.cloud/hinglish/) · [Download](https://github.com/itspsr/bharatbox/releases/tag/v3.0.0-beta.1) · [Docs](docs/INSTALL.md) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md)

[English](README.md) · [हिन्दी](README.hi.md) · [Hinglish](README.hinglish.md)

Purane laptop aur hard drive ko ghar ka photo cloud aur family locker banayein. Ghar ke Wi-Fi par chalayein, bina monthly software fees ke.

![Sheets · do browsers mein saath editing](docs/site/assets/sheets.gif)

**3.1 Smart Family Cloud Beta — source candidate.** [Implementation aur tests ka status](docs/V3_1_BETA_STATUS.md), [Local AI guide](ai/README.md) aur [Takeout staging guide](docs/TAKEOUT.md) dekhein. Naya release verify hone tak downloads published 3.0 beta ke hain.

<details>
<summary>Is page par</summary>

[1](#why) BharatBox kyun? · [2](#tools) Features · [3](#get) Downloads · [4](#setup) 5 minute mein setup · [FAQ](#faq)

</details>

<div id="why"></div>

## Recommended setup — polish source Beta

SSD par OS/database, HDD par files, family ke liye private Tailscale access aur ek separate Restic backup rakho. Published download abhi purana development preview hai; 3.1 source candidate nayi public release nahi hai.

Disposable CI par [video previews](docs/VIDEO_PROCESSING.md), 2 GiB upload recovery, [WebDAV](docs/MOBILE_SYNC.md) (rclone aur litmus Class 1), MinIO/Restic recovery aur Docker rollback pass hue. 149b6060 par chaaron core CI jobs pass hue. Naye source mein Drive copy/star/share aur Undo, Hindi/Hinglish workspace controls, exact-case WebDAV lookup, scheduled health checks aur fresh-project recovery jode gaye hain. 46e174a5 par Windows/Linux installer, rollback, HTTP upload recovery, 17 Docker API tests aur Chromium Drive/Notes/Reminders/Sheets mutation tests pass hue. ad22a589 par MinIO se fresh Compose recovery, 128 original objects, login aur download verify hue. Follow-up mein sheet grid controls samet 339 localized entries aur gallery improvements hain; 73 local Node tests pass hue. Full browser CI aur gallery strict frame target pending hain. Real devices aur offsite accounts Untested hain. Update se pehle [status](docs/POLISH_RELEASE_STATUS.md) dekho.

| Feature | Status | Guide |
| --- | --- | --- |
| Installer aur browser app | Beta | [Install](docs/INSTALL.md), [PWA](docs/PWA_INSTALL.md) |
| Phone auto-upload | Beta; real phone Untested | [Mobile sync](docs/MOBILE_SYNC.md) |
| HTTPS aur private access | Server Untested | [HTTPS](docs/HTTPS.md), [Tailscale](docs/TAILSCALE.md) |
| Backup aur safe update | Real drive Untested | [Backup](docs/BACKUP_RESTIC.md), [Updates](docs/SAFE_UPDATES.md) |

## BharatBox kyun?

- Files kahan rakhni hain, aap chunein.
- Purane computer aur drive ko phir kaam mein laayein.
- Pehle ek photo save karke dekhein.

<div id="tools"></div>

## Features

| Features | Status | Kahan chalega |
| --- | --- | --- |
| Drive · Photos · Notes · Reminders | Beta | Ghar ka Wi-Fi |
| Vault · Sheets | Beta | Badi files aur shared sheets ki copy alag rakhein |
| Study Hub | Available | [Guide](docs/STUDY_HUB.md) |
| Android · USB · Pi | Untested | Device trials baaki hain |

## Jhalak

| Jodein | Vault | Sheets |
| --- | --- | --- |
| ![Connect](docs/site/assets/connect.webp) | ![Locker](docs/site/assets/locker.webp) | ![Sheets](docs/site/assets/collaborate.webp) |
| ![Photos illustration](docs/site/assets/photos.webp) | ![Vault illustration](docs/site/assets/vault.webp) | ![Sheets illustration](docs/site/assets/sheets.webp) |

3.0 testing · Demo drive aur sample files ke saath desktop recording.

| Backup Drive | Files wapas laayein |
| --- | --- |
| ![Backup Drive](docs/site/assets/drive-setup.gif) | ![Files wapas laayein](docs/site/assets/select-restore.gif) |

<div id="get"></div>

## Downloads

**v3.0.0-beta.1 · Development Preview** · [Release](https://github.com/itspsr/bharatbox/releases/tag/v3.0.0-beta.1) · [SBOM](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/sbom.json)

Pehle ek sample photo bhej kar dekhein. Original files sambhal kar rakhein aur alag backup banayein.

| Platform | Install | SHA-256 |
| --- | --- | --- |
| Android · debug | [APK](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-debug.apk) · [AAB](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-debug.aab) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| iOS · unsigned archive | [XCArchive](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-unsigned.xcarchive.zip) · [Guide](docs/IOS_SIDELOAD.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| macOS DMG · unnotarized | [DMG](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-universal-unnotarized.dmg) · [Guide](docs/MACOS_GATEKEEPER.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| Windows EXE / ZIP | [EXE](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-portable.exe) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-windows-portable.zip) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| Linux DEB / ZIP / AppImage | [DEB](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-amd64.deb) · [ZIP](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-linux-x64-portable.zip) · [AppImage](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/BharatBox-v3.0.0-beta.1-x86_64.AppImage) · [Guide](docs/INSTALL.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| Docker v2.3.0 | [Guide](docs/INSTALL.md) | [SHA-256](docs/DOWNLOADS.md#container-digest) |
| Pendrive | [Guide](docs/PENDRIVE.md) | [SHA256SUMS](https://github.com/itspsr/bharatbox/releases/download/v3.0.0-beta.1/SHA256SUMS) |
| Pi v2.3.0 · [Guide](docs/PI.md) | [ARM64 · Untested](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-pi-arm64-untested.img.xz) | [SHA-256](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/SHA256SUMS) |

<div id="setup"></div>

## 5 minute mein setup

1. [Guide](docs/INSTALL.md) se server shuru karein.
2. Dono devices ek Wi-Fi par jodein. Phone se computer ka QR scan karein.
3. Ek photo bhej kar computer par kholein. Original sambhaal kar rakhein.

## Madad

[Remote access](docs/REMOTE_ACCESS.md) · [Backup & restore](docs/BACKUP.md) · [Pendrive](docs/PENDRIVE.md) · [Hotspot](docs/HOTSPOT_MODE.md) · [Family accounts](docs/FAMILY.md)

## Tulna

| Service | Kis kaam ke liye |
| --- | --- |
| BharatBox | Apne computer par family library |
| Google Drive / Photos | Cloud par files aur photos |
| iCloud | Apple devices ka sync |
| DigiLocker | Jaari kiye gaye documents |

## v3.0 mein naya

Portable ab upgrade se pehle database ki copy banata hai. Homepage English, Hindi aur Hinglish mein padhein. [Roadmap](ROADMAP.md)

### Abhi kya baaki hai

Dono editions mein accounts ka support alag hai. Decryption rukne par phir shuru karna pad sakta hai. Alag copy rakhein aur restore test karein.

## FAQ

<details>
<summary>Kya storage bhi free hai?</summary>

Disk aur bijli ka kharcha aapka hai. Software ki subscription nahi hai.

</details>

## Community aur support

[Contribute](CONTRIBUTING.md) · [Good first issues](https://github.com/itspsr/bharatbox/labels/good%20first%20issue) · [Support](https://github.com/itspsr/bharatbox/issues) · [Family trials](marketing/FAMILIES.md) · [FOSS United](https://fossunited.org/)

[Demo dekhein](https://bharatbox.cloud/try.html) · [Indie Hackers](https://www.indiehackers.com/product/bharatbox)

## Contributors

- [@Phantom6Paradise7](https://github.com/Phantom6Paradise7) wrote a [beginner recovery drill](https://github.com/itspsr/bharatbox/pull/103) showing how to back up a test image, restore it to a separate folder, and compare both copies byte for byte.
- [@Divyanshgupta2580](https://github.com/Divyanshgupta2580) added a [desktop restore regression test](https://github.com/itspsr/bharatbox/pull/87) that checks files stay inside the selected folder.
- [@suirindo](https://github.com/suirindo) proposed a [Sheets CSV regression test](https://github.com/itspsr/bharatbox/pull/22) that checks whether Hindi text and quoted fields survive export and reimport.
- [@rishav-raj-genx](https://github.com/rishav-raj-genx) documented [Android setup options](https://github.com/itspsr/bharatbox/pull/21), comparing the on-device demo with a personal server.

[See all contributors](https://github.com/itspsr/bharatbox/graphs/contributors)

## BharatBox ko support karein

Development mein madad ke liye button dabayein ya QR scan karein.

**[Sponsor @itspsr on GitHub](https://github.com/sponsors/itspsr)**

[<img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60">](https://www.buymeacoffee.com/Bharatboxcloud)

[<img src="docs/buy-me-a-coffee-qr.png" alt="BharatBox · Buy Me a Coffee QR" width="210" height="210">](https://www.buymeacoffee.com/Bharatboxcloud)

[<img src="docs/ko-fi-button.svg" alt="Support on Ko-fi" width="217" height="60">](https://ko-fi.com/bharatboxcloud)

[<img src="docs/ko-fi-qr.png" alt="BharatBox · Ko-fi QR" width="205" height="205">](https://ko-fi.com/bharatboxcloud)

[Bitcoin](https://bharatbox.cloud/#support)

## Security

Report security issues privately by email.

## License

[AGPL-3.0](LICENSE) · [Art & recordings](ASSETS_LICENSES.md) · BharatBox · Made in India
