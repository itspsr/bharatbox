# Project status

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
| P7 | Release | Partial. Compose recovery tested. No stable release or hosted deployment |

## Verification

- [Compose and web CI](https://github.com/itspsr/bharatbox/actions/runs/48992564088) passed lint, production build, 16 Node tests, one Python grouping test, 15 API scenarios, restart persistence, Chromium and cold restore with TOTP and file byte verification.
- [Flutter CI](https://github.com/itspsr/bharatbox/actions/runs/48992564114) passed analysis, three tests and Android debug APK compilation.
- [Activity and language CI](https://github.com/itspsr/bharatbox/actions/runs/48992814471) covered owner isolation and switching between Hindi and English across reload. Hindi covers sign-in, navigation and common Drive actions.
