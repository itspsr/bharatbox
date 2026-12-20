# BharatBox

**Your family cloud on a spare computer**

## Short · 160 characters

Turn a spare computer into a home for family photos, files and notes. BharatBox is open source, runs on your hardware and has no monthly software fee. See demo.

## Medium · 300 characters

BharatBox turns a spare computer into a family cloud. Pair an Android phone over home Wi-Fi, send one photo and open the copy. The full server adds notes, reminders, spreadsheets and an encrypted Vault. You choose the disk, manage backups and pay no monthly software fee. Try the no-login demo first.

## Long · 150 words

What happens when your phone fills up with family photos? With BharatBox, you can put a spare computer and a hard disk to work. Start small. Pair an Android phone over home Wi-Fi, send one photo, then open the copy on your computer before moving anything else.

The full server runs with Docker Compose. It brings photos, files, notes, reminders and spreadsheets together so you can keep a family budget beside the receipts. The desktop Vault beta encrypts files in your browser. A separate Portable edition lets you try a simpler setup with its own library.

I built BharatBox to give people another choice when they run out of free cloud storage. The software is open source and has no monthly fee. You supply the hardware, power and backups. Keep your originals until you have restored a sample from a second disk. Try the sample workspace before installing anything locally.

## Maker story

I built BharatBox because people who already own a computer and a disk should have a way to keep their files without adding another monthly bill. I wanted anyone willing to run a home server to have that choice, including families more comfortable with Hinglish setup instructions.

## Five features to demonstrate

1. Pair an Android phone and try one Photo Drop transfer on home Wi-Fi. Keep the app open.
2. Organize files in Drive and browse photos on the full server.
3. Keep a household checklist in Notes and set reminders.
4. Edit a budget together and restore a named Sheets checkpoint in beta.
5. Encrypt a file in the desktop Vault beta, up to 4 GiB per file.

## Positioning

India-built open-source software project, started 2026 per maker. AGPL-3.0. For households and self-hosters who want to choose the disk and avoid a recurring software bill. Tags include self-hosted, cloud storage, photo backup, productivity, family, open source and Android.

Compare by use case only. Google Drive and Dropbox overlap on file storage, Google Photos on photo libraries, Nextcloud on self-hosted files. No claim of feature parity, automatic iCloud replacement or included storage.

Web and self-hosted Docker Compose. Android debug beta, macOS DMG, Windows portable and Linux AppImage. iOS is an unsigned developer archive. USB companion hardware testing is pending. Avoid plug-and-play guarantees, Cloudreve affiliation and claims of a built-in AI model.

## Links and media

[Site](https://itspsr.github.io/bharatbox/) · [Sample workspace](https://itspsr.github.io/bharatbox/try.html) · [GitHub](https://github.com/itspsr/bharatbox) · [Downloads](https://github.com/itspsr/bharatbox/releases/tag/v2.3.0) · [Debug APK](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-debug.apk) · [DMG](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-universal.dmg) · [Unsigned iOS archive](https://github.com/itspsr/bharatbox/releases/download/v2.3.0/BharatBox-v2.3.0-unsigned.xcarchive.zip)

[512 logo](launch-assets/logo-512.png) · [128 logo](launch-assets/logo-128.png) · [Tour video](launch-assets/tour.mp4)

![Drive](launch-assets/workspace-small.webp)

![Shared budget from 2.2](launch-assets/live-sheet-22.png)

![Notes](launch-assets/notes.webp)

![Reminders](launch-assets/reminders.webp)

![Sheets](launch-assets/sheets.webp)

![Vault](launch-assets/vault.webp)

## AI directory copy

[BharatBox MCP](https://github.com/itspsr/bharatbox/tree/main/mcp) is an optional local stdio connector. Six read-only tools are enabled by default for searching Drive and Notes, listing photos, reminders and spreadsheets, and checking quota. Requires a full server and a trusted client. Use a dedicated non-admin account. A hosted model may receive results. The preview ships in the repository and is unpublished on npm.
