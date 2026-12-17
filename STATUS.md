# Project status

## MCP preview

- Added the local stdio adapter, terminal sign-in, Dockerfile and [setup instructions](mcp/README.md). Four client tests passed against a temporary HTTP fixture.
- Next verify the container against a running Compose stack and exercise a real client with a dedicated account. The session is account-wide. Tool filters are local.

## [Phases 8–13](https://github.com/itspsr/bharatbox/issues/33)

- **8. Android reliability (Testing)** — Run backup and Pocket transfers on two phones. Verify a signed upgrade keeps files.
- **9. Testers and contributors (Open)** — Join a beta task, report the result or pick a starter issue.
- **10. Desktop sync and remote access (CLI preview)** — Save new Drive versions locally over HTTPS. Desktop OS tests and two-way sync remain open.
- **11. Old phone cloud server (Prototype)** — Test the local Wi-Fi inbox. Always-on hosting still needs research.
- **12. AI family cloud (Experiment)** — Limit local photo processing to an owned album with consent. Model and household trials are pending.
- **13. Public stable launch (Pending)** — Require a verified signing identity, device upgrade, recovery evidence and release review.

Beta 15 is a debug build. Only publish a stable release after the owner verifies the certificate, an in-place upgrade and independent restore and device reports. Preserve the previous package and data backup for rollback. Never downgrade a live database without a matching snapshot.

## Verification review · 13 December 2026

[Main CI at 93f6006](https://github.com/itspsr/bharatbox/actions/runs/49073344858) passed lint, build, 16 unit tests, 15 API tests, restart persistence, Chromium and encrypted restore. Local recheck passed four photo and vault tests and one Python similarity grouping test.

| Phase | Verified working | Remaining checks or work |
| --- | --- | --- |
| P5 | Private photo indexing, duplicate detection, album previews and revocation. [Android CI](https://github.com/itspsr/bharatbox/actions/runs/48993295973) passed analysis, three tests and debug APK build. Mobile source and workflow are unchanged since that run. | Test foreground backup and biometric unlock on a phone, implement automatic background backup and verify iOS. |
| P6 | Vault encryption, passphrase and recovery key round trips, account activity isolation and similarity grouping logic. | Test the browser vault flow and real CLIP, YuNet and SFace inference. Verify HTTPS and storage encryption on the deployment host. |
| P7 | Compose startup and encrypted restore on a fresh stack with TOTP login and byte-for-byte file comparison. [Project website](https://itspsr.github.io/bharatbox/) published. | Stable v0.1.0 tag and release outstanding. The public site presents the project. The application runs on the operator’s server. |

## Done

- Published the initial source checkpoint on GitHub.
- Tested signup and login, revocable sessions, private folders, quota checks, and authenticated downloads.
- Tested multipart upload completion, cancellation, and resume against PostgreSQL 17 and an S3 emulator. Chromium covered signup, folders, file transfer, reload, and sign-out at desktop and mobile widths.

## Latest P1 verification

- Local production build and lint passed.
- Unit tests: 7 passed.
- PostgreSQL 17 and S3 emulator API tests: 4 passed.
- Chromium: 4 scenarios passed, including Drive at 390px and 1280px, TOTP and session management, and the PWA offline fallback.
- GitHub Actions [run 48625067974](https://github.com/itspsr/bharatbox/actions/runs/48625067974) passed lint, production build, 7 unit tests, fresh Compose startup, 4 real PostgreSQL and MinIO API scenarios, container recreation with persisted TOTP and bytes, and all 4 Chromium scenarios.

## Latest P2 verification

Drive passed [GitHub Actions run 48784012210](https://github.com/itspsr/bharatbox/actions/runs/48784012210), including lint, production build, unit and API tests, fresh Compose startup, persistence, and Chromium end-to-end tests. The verified implementation includes item management, versions, share links, bounded previews, and upload cleanup.

## Exact next step

Test push delivery and Flutter biometric unlock on a physical Android device against an HTTPS host. Exercise recovery after interruption. Run iOS on a Mac. Before a stable release, validate offline AI with licensed model weights, complete Hindi coverage and verify deployment storage encryption.

| Phase | Scope | Status |
| --- | --- | --- |
| P1 | Foundation and auth | Working |
| P2 | Drive | Working |
| P3 | Notes and Reminders | Working for offline edits, reconnect, recurring inbox and completion. External push delivery unverified |
| P4 | Sheets | Working for tested workbook storage, CSV, chart and XLSX round trip. Complex Excel fidelity unverified |
| P5 | Photos and mobile | Partial. Photo API tested, Android debug build passed. Foreground backup only. No device or iOS verification |
| P6 | AI and security | Partial. Vault unit tests and account activity API tested. Local analysis CLI requires separate models. Storage encryption outside Vault is operator managed |
| P7 | Release | Partial. Compose recovery tested. Project website published. Stable release pending |

## Verification

- [Compose and web CI](https://github.com/itspsr/bharatbox/actions/runs/48992564088) passed lint, production build, 16 Node tests, one Python grouping test, 15 API scenarios, restart persistence, Chromium and cold restore with TOTP and file byte verification.
- [Flutter CI](https://github.com/itspsr/bharatbox/actions/runs/48992564114) passed analysis, three tests and Android debug APK compilation.
- [Activity and language CI](https://github.com/itspsr/bharatbox/actions/runs/48992814471) covered owner isolation and switching between Hindi and English across reload. Hindi covers sign-in, navigation and common Drive actions.

## Android beta 2

[Flutter verification](https://github.com/itspsr/bharatbox/actions/runs/49110536385) passed five tests, APK compilation, signature verification and a checksum comparison after downloading the prerelease. [Web CI](https://github.com/itspsr/bharatbox/actions/runs/49110536358) passed. A local Chromium test with a simulated HTTPS origin decoded the server QR correctly. Next, test scanning, biometric login and foreground upload on a physical phone against a private HTTPS deployment.

## Local demo

[CI run 49112109587](https://github.com/itspsr/bharatbox/actions/runs/49112109587) started an isolated Compose demo on loopback port 8181 and tested the 2FA challenge, authenticated login, logout and code replay rejection. No public demo backend is deployed.

## Android beta 3

[Seven Flutter tests passed](https://github.com/itspsr/bharatbox/actions/runs/49136474989), including demo login, rejection of missing and reused codes, chunk handling and clearing the preview on exit. The downloaded APK checksum matched. This in-process demo does not verify remote backup or physical device behavior.

## Android v0.1.0-beta.4

[Android build and release](https://github.com/itspsr/bharatbox/actions/runs/49138787626) passed analysis, eight tests, APK build, signature and release checksum verification. [Server CI](https://github.com/itspsr/bharatbox/actions/runs/49138787415) passed including the local demo. The app now includes Drive folders, upload batches, search, downloads and a photo grid. The in-memory demo supports multiple files. A dedicated Docker demo can use DEMO_ORIGIN for private HTTPS.

Next, install Beta 4 on a biometric Android phone. Pair with the HTTPS demo via QR, upload a PDF, video and JPEG, check web Drive and compare downloaded bytes. Physical device checks and public hosting remain pending.

## Android v0.1.0-beta.5

[Flutter verification and APK release](https://github.com/itspsr/bharatbox/actions/runs/49142613686) and [server CI](https://github.com/itspsr/bharatbox/actions/runs/49142613628) passed. Eleven Flutter tests and 17 local Node tests passed. Update the server before using the new origin check. Beta 5 adds server-first pairing, conditional MFA, quota display, one-part upload read-ahead, streaming downloads on Android 10+ and responsive navigation. The web workspace includes a large-screen fullscreen layout.

Next, verify QR, biometrics and Downloads with a file over 32 MiB on a physical Android device. Compare checksums and measure throughput on LAN. Verify TV browser focus with a remote. Public demo hosting remains pending.

## Android v0.1.0-beta.6

[Android release](https://github.com/itspsr/bharatbox/actions/runs/49144710497) passed analysis, 12 Flutter tests, build and release verification. The two-second launch and pairing banner share a vector animation and respect reduced motion. Setup help links the demo and QR scanner. Hostnames default to HTTPS. Website guides include a Docker ZIP install path.

Next, test Android cold start, QR pairing and streaming downloads on a physical device. Test a clean ZIP installation on desktop.

## Android v0.1.0-beta.7

Integrated PR #21 with corrected upload destinations. The Android guide compares demo storage and personal servers. [Flutter tests, APK and checksum](https://github.com/itspsr/bharatbox/actions/runs/49214620671) and [server CI](https://github.com/itspsr/bharatbox/actions/runs/49214620632) passed. All 12 Flutter tests passed, including the app switch and timeout checks. Next, verify exit confirmation, large downloads, QR and authenticator switching on a physical phone.

## December 17, 2026 · Discovery
Added demo star links and optional feedback, Android installation video, comparison guides, Pocket Server sitemap entry and voting discussion #34. Google verified the project URL prefix and accepted sitemap.xml. Next, check indexing after Google processes the sitemap.

## December 17, 2026 · Search guides
Matched nine search topics to existing canonical pages and linked them from the README. Next, check Google’s sitemap fetch and coverage after recrawling.
