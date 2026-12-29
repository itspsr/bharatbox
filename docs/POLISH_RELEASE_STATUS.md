# Polish source candidate: verification status

The branch prepares a minor-version candidate, not a new published download. Keep an independent backup. The following is a progress record, not an assertion that the whole checklist is complete.

| Item | Status | Evidence and remaining scope |
| --- | --- | --- |
| A1 PWA | Complete | Configured Chromium at 149b6060 passed install prompt, offline shell, authenticated share target and exact Drive download. Native installs Untested. |
| A2 Optimistic UI | Complete | ad22a589 configured Chromium passed Drive copy/star/move/share rollback and Undo, Notes offline queue and create/rename/delete rollback, Reminders create/edit/delete rollback/Undo, Sheets metadata rollback/Undo and CSV/XLSX round trip, and Photos favourites, album and Trash rollback/Undo. |
| A3 Command palette | Complete | Owner-scoped search and actions, keyboard selection, focus restoration and localized shortcut help; configured Chromium acceptance passed at f353247. Native assistive-tech device verification Untested. |
| A4 Localization | Partial | Photos dates, recovery counts and Sheets revision prompts now support English, Hindi and Hinglish. Placeholder tests passed. Some dynamic errors and vendor formula help remain in English. Native review pending. |
| A5 Media queue | Complete | Persistent leased jobs, retries, backfill/pause and WebP processing; FFmpeg poster and preview jobs with cancellation. Interrupted jobs retry from the original; real CI worker termination and recovery verified. One job at a time, bounded preview sizes; physical 4 GiB laptop performance Untested. See item 1. |
| A6 Progressive gallery | Partial | Default batches of up to 20,000 uploads. A 20,001-item Chromium fixture reached older uploads, returned to newest and explicitly loaded the entire library. Search and duplicates are batch-scoped until full load, which uses more memory. Frame target pending. |
| A7 Resumable upload | Complete | Real 2 GiB HTTP interruption, API restart, 256 part receipts and full download digest verified in CI. Expired multipart cleanup passed in Docker integration. |
| A8 WebDAV | Complete | ad22a589 actual rclone and all four Class 1 litmus suites passed with exact-case credential lookup and representative client fixtures tested in Docker API. Case-only sibling duplicates remain disallowed by design; optional Class 2 locks unsupported. Real vendor apps Untested. |
| A9 Installer | Complete | Actual Linux guarded installer/re-run/stop checks passed at 8067988. Windows runner at 1d15529 passed PowerShell dry-run, separate storage validation, missing Docker, port conflict, fresh project, re-run and stop using a mocked Docker boundary. Physical Windows/HDD install Untested. |
| A10 Health | Complete | Mock provider delivery, retry and cooldown, in-app alert and policy settings, actual PostgreSQL integrity check previously passed. Added opt-in scheduled integrity and notify-only release detection; local summary and schedule tests, build and lint pass. Real provider delivery and published-feed reachability Untested. |
| A11 Sessions | Complete | Device labels, last seen, revoke others, activity CSV/JSON export and export-confirmed archive retention. Disposable PostgreSQL retention fixture passed at f353247; unconfirmed logs are protected. Local Vault decryption is not observable. |
| A12 E2E | Partial | All seven configured Chromium suites passed at dde9eb36. Local synthetic SUM, stale save, Vault and gallery tests passed. Latest integrated acceptance and flake-free results pending. |
| B1 HTTPS | Untested | Caddy overlay and setup guide; certificate issuance needs a real domain. |
| B2 Tailscale | Untested | Host-client workflow documented; account and network test required. |
| B3 Tunnel | Untested | Share-only proxy and optional tunnel overlay; real account/domain/rate rules pending. |
| B4 Storage | Untested | Opt-in fresh-project binding and installer prompts; real SSD/HDD validation pending. |
| B5 Power | Untested | Power recovery guidance and automated API/worker restart tests pass; physical BIOS AC recovery, UPS and power-cut tests need real hardware. |
| B6 SMART | Untested | Mock smartctl parsing/threshold, sanitized report and mock dispatcher tests; real USB bridge and live notification delivery need hardware/account. |
| B7 Restic | Partial | Real MinIO/Restic backup and recovery with 128 verified originals, login and download passed at dde9eb36. Browser scheduling and selective restore are available. Destination configuration, retention and full workspace import are host-managed. R2/B2 Untested. |
| B8 Update | Partial | Healthy and broken Docker candidates with cached image and digest recovery passed at dde9eb36. All eight services now opt out by default and request monitoring only on opt-in. Local policy inspection and 13 controller tests passed. Compose runtime check pending. |
| C1 Guides | Complete | English operator guides with Hindi and Hinglish quick guidance for all 13 requested topics. Physical setup remains Untested. |
| C2 README | Complete | Three READMEs, changelog and translation review list updated. Public downloads unchanged. |
| C3 Website | Partial | Three localized candidate pages now include self-hosting, backup, updates and mobile sync as sections to preserve the URL inventory. 1,597 local destinations and 70 canonical pages checked. Local performance varied below target. Live deployment pending. |

## Additional acceptance criteria

| Item | Status | Evidence and open work |
| --- | --- | --- |
| 1 Video | Complete | Real worker restart at dde9eb36 with synthetic 42,073,885-byte 1080p input, two attempts and 57 s recovery. Original digest preserved. Restart re-encodes from source. Physical 4 GiB machine Untested. |
| 2 Gallery | Partial | See A6 and the synthetic measurements below. The stricter frame target is still open. |
| 3 Optimistic changes | Complete | ad22a589 Chromium passed all five app rollback/Undo fixture groups, including Photos favourite, album, Trash and Drive copy, star, share. |
| 4 WebDAV | Complete | ad22a589 actual rclone and four scoped Class 1 litmus suites, representative Docker API and Chromium upload-to-UI passed. Case-only sibling names disallowed; optional locks unsupported and real vendor apps Untested. |
| 5 Alerts and retention | Complete | Export-confirmed retention, mock Telegram/SMTP/HTTPS delivery, retry/cooldown, configurable thresholds and opt-in weekly DB integrity and daily notify-only update checks. Local schedule/report tests pass; actual PostgreSQL check passed previously. Live providers Untested. |
| 6 Workspace recovery | Partial | See B7. Real MinIO and fresh-project recovery passed. Full destination and import controls are host-side. |
| 7 Update rollback | Partial | See B8. Real synthetic Docker drill took 146 s at dde9eb36. New monitoring checks need Compose verification. |
| 8 Acceptance | Partial | See A12. SUM returned 51 and a stale write preserved the local draft against a fixture API. Two synthetic traces verified. Current integrated runner result required. |

## Evidence and open gates

[Core CI on dde9eb36](https://github.com/itspsr/bharatbox/actions/runs/52291076076) passed all five jobs, including the previously failing snapshot selector and smart-photo origin. Six workflows passed, while both Apple jobs were cancelled in Development beta. Newer source requires its own checks.

The follow-up adds localized feedback, bounded default gallery batches, synthetic browser traces, a two-tab Sheets test, a Vault browser check and opt-in monitoring labels. Production build, ESLint and 75 Node tests passed locally with zero skips. All four production npm audits returned zero findings. The 128 MiB Chromium Vault round trip and separate interrupted restore passed. These are software checks on synthetic data.

Latest local gallery measurements use a production build with an intercepted catalog API. The Chromium process RSS includes shared pages. Under 4× CPU slowdown the default gallery met its DOM and RSS limits and restored scroll, but missed 16.7 ms p95. Compare measurements only within the same runner configuration.

| Synthetic records | Peak tiles | Gallery nodes | Peak RSS (MiB) | Frame p95 (ms) |
| --- | --- | --- | --- | --- |
| 5,000 | 45 | 154 | 443.9 | 67.4 |
| 10,000 (1× CPU) | 45 | 154 | 472.3 | 33.5 |
| 20,000 | 45 | 154 | 478.7 | 86.9 |

Keep the PR in draft until current CI, Apple builds, localization, gallery performance and browser acceptance have been verified. The source candidate does not publish a release or deploy the live website.

## Review and recovery

Draft. Merge 2c683da includes #128 through 6df9148. An exact comparison of both merge parents against their common ancestor identifies 25 shared changed paths (the earlier 22-path summary was incomplete). Fifteen conflicts were reported reconciled on the polish branch. Review this combined change and consider #128 superseded after confirming coverage. No release requested.

| Overlap area | Shared paths |
| --- | --- |
| CI and package validation | `.github/workflows/ci.yml`, `.github/workflows/development-beta.yml`, `scripts/beta_packages.py`, `scripts/test_beta_packages.py`, `scripts/site_checks.py` |
| Shared server core | `apps/api/src/photos.sql`, `apps/api/src/photos.ts`, `apps/api/src/schema.sql`, `apps/api/src/storage.ts` |
| Gallery frontend | `apps/web/app/photos.tsx`, `apps/web/app/style.css` |
| Dependencies and versions | `package.json`, `package-lock.json`, `portable/package.json`, `portable/package-lock.json`, `mobile/pubspec.yaml` |
| Tests | `tests/backup-receipt.test.ts`, `tests/browser_setup.py` |
| Public docs and localization | `README.md`, `README.hi.md`, `README.hinglish.md`, `CHANGELOG.md`, `docs/index.html`, `docs/sitemap.xml`, `translations/REVIEW_NEEDED.md` |

This maps the historical merge overlap. The current follow-up does not change the
sitemap, domain configuration or verification files.

Before upgrading, keep an independent backup of database and file storage and rehearse recovery in a fresh project. Preserve existing volumes. The online export is supplemental. Avoid switching back to an older image against an incompatible database.

After merge, check the Pages deployment, request the root, /hi/ and /hinglish/ on bharatbox.cloud, verify language, canonical and alternate links, open each rendered README on GitHub and compare linked downloads against release checksums.
