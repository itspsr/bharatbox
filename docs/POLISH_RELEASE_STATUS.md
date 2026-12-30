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
| A7 Resumable upload | Complete | 6de9db41 real HTTP transfer of 2 GiB synthetic data in 256 parts, network interruption after 230, Compose restart and exact download verification in 46 s. Expired parts tested in API integration. |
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
| B7 Restic | Partial | The admin panel now selects host-approved USB, S3 and rclone destinations, UTC schedules and retention opt-out. Local Restic, SQL and Chromium fixture checks passed. MinIO recovery verified 128 originals at dde9eb36. New integrated checks pending. Fresh-project import remains host-side. |
| B8 Update | Complete | 6de9db41 passed both Compose Watchtower monitoring policy and Docker healthy/broken update recovery with cached image and matching digest. Local controller tests 13/13. Physical server Untested. |
| C1 Guides | Complete | English operator guides with Hindi and Hinglish quick guidance for all 13 requested topics. Physical setup remains Untested. |
| C2 README | Complete | Three READMEs, changelog and translation review list updated. Public downloads unchanged. |
| C3 Website | Partial | Three localized candidate pages now include self-hosting, backup, updates and mobile sync as sections to preserve the URL inventory. 1,596 local destinations and 70 canonical pages checked. Local performance varied below target. Live deployment pending. |

## Additional acceptance criteria

| Item | Status | Evidence and open work |
| --- | --- | --- |
| 1 Video | Complete | 6de9db41 real worker restart with synthetic 42,073,885-byte 1080p input, two attempts, 56 s recovery and matching original digest. Physical 4 GiB laptop Untested. |
| 2 Gallery | Partial | See A6 and the synthetic measurements below. The stricter frame target is still open. |
| 3 Optimistic changes | Complete | ad22a589 Chromium passed all five app rollback/Undo fixture groups, including Photos favourite, album, Trash and Drive copy, star, share. |
| 4 WebDAV | Complete | ad22a589 actual rclone and four scoped Class 1 litmus suites, representative Docker API and Chromium upload-to-UI passed. Case-only sibling names disallowed; optional locks unsupported and real vendor apps Untested. |
| 5 Alerts and retention | Complete | Export-confirmed retention, mock Telegram/SMTP/HTTPS delivery, retry/cooldown, configurable thresholds and opt-in weekly DB integrity and daily notify-only update checks. Local schedule/report tests pass; actual PostgreSQL check passed previously. Live providers Untested. |
| 6 Workspace recovery | Partial | See B7. Verified the schedule and selection controls with an intercepted API and the database operations separately. Full server import uses an isolated project. Real R2/B2 Untested. |
| 7 Update rollback | Complete | 6de9db41 passed two Docker tests. The synthetic rollback drill took 147 seconds. No live server was updated. |
| 8 Acceptance | Partial | See A12. SUM returned 51 and a stale write preserved the local draft against a fixture API. Two synthetic traces verified. Current integrated runner result required. |

## Evidence and open gates

[Core CI on dde9eb36](https://github.com/itspsr/bharatbox/actions/runs/52291076076) passed all five jobs, including the previously failing snapshot selector and smart-photo origin. Six workflows passed, while both Apple jobs were cancelled in Development beta. Newer source requires its own checks.

The follow-up adds localized feedback, bounded default gallery batches, synthetic browser traces, a two-tab Sheets test, a Vault browser check and opt-in monitoring labels. Production build, ESLint and 79 Node tests passed locally with zero skips. All four production npm audits returned zero findings. The 128 MiB Chromium Vault round trip and separate interrupted restore passed. These are software checks on synthetic data.

[Website checks at 6de9db41](https://github.com/itspsr/bharatbox/actions/runs/52472275556) scored 100 in performance, accessibility, best practices and SEO for all six homepage runs with CLS 0. Local mobile performance scores were 79, 99 and 90 for English, Hindi and Hinglish. The local setup tests passed at 360, 768 and 1,440 px. CodeQL and hygiene passed at that checkpoint. No claim about all open repository alerts is made.

The backup follow-up adds database columns with backward-compatible defaults. Keep file and database backups before upgrading. Upgrade the host helper together with the API. The default repository remains selected until an administrator chooses another. Local verification covered SQL initialization twice, scheduled backup and retention controls, rejected destinations, a mocked admin browser workflow and the separate real local Restic test.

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
