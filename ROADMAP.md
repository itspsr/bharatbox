# BharatBox 3.1 · Smart Family Cloud Beta

The [3.1 candidate verification tracker](docs/V3_1_BETA_STATUS.md) records what changed, tested and remains blocked. The current public downloads are v3.0.0-beta.1.

Next: validate full server and Portable account parity, run real Android overnight and Pocket external storage tests, complete the persistent local photo index and direct Google Takeout migration, and verify all beta platform packages before publishing. All existing Stable approval gates remain unchanged.

## BharatBox 3.0 · Historical development preview

The current downloads are v2.3 beta. The preview adds Portable database snapshots, timed Android batches and three homepage languages. See [release gates](docs/RELEASE_GATES.md) and [open work](https://github.com/itspsr/bharatbox/issues).

Five minutes is a setup target. We need ten voluntary, timed backups and independent restores to assess it. Record failures as well as successful runs.

## What ships and what needs testing

| Milestone | In the beta | Next acceptance test |
| --- | --- | --- |
| [Drive and Android](https://github.com/itspsr/bharatbox/issues/72) | Common transfer and trash checks, ranked search and resumable scheduled folders on the full server | Shared account and folder behavior, real phone reboot and battery saver |
| [Recovery and access](https://github.com/itspsr/bharatbox/issues/73) | Desktop backup wizard for prepared drives, stop-before-eject and staged offline updates | Wrong media and offline restore with real disks, remote access and network limits |
| [Vault and collaboration](https://github.com/itspsr/bharatbox/issues/74) | Large file recovery, five-client edit test, seven-language controls and OCR samples | Interrupted decryption resume, real browsers on separate devices, complete translations |
| [Hardware and families](https://github.com/itspsr/bharatbox/issues/75) | Linux AppImage, hotspot walkthrough and a Pi lab image | Device testing, household feedback and store distribution |

[Known issues](docs/KNOWN_ISSUES.md) · [Study Hub](docs/STUDY_HUB.md) · [Family trials](marketing/FAMILIES.md) · [OCR results](docs/OCR_RESULTS.md)

## Later experiments

- Import Takeout albums and sidecars with explicit time zone handling. Reclaim phone space only after independent byte verification and two confirmations.
- Photographer galleries with derivative-only watermark, password, favourites and revocation. Keep originals by default. Add opt-in WebP/HEVC transcoding, Chromecast/DLNA tests, savings images and optional attribution.
- Signed Windows installer, multi-architecture container tests, iOS background limits, TestFlight and Mac notarization. No App Store listing or billing yet.

## 3.0 development gates

- [Shared migration and Android overnight transfers](https://github.com/itspsr/bharatbox/issues/72)
- [Resumable restore and device approval](https://github.com/itspsr/bharatbox/issues/73)
- [Vault recovery, languages and Sheets identity](https://github.com/itspsr/bharatbox/issues/74)
- [Hardware and household acceptance](https://github.com/itspsr/bharatbox/issues/75)
