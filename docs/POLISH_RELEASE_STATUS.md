# Polish source candidate: verification status

The branch prepares a minor-version candidate, not a new published download. Keep an independent backup. The following is a progress record, not an assertion that the whole checklist is complete.

| Item | Status | Evidence and remaining scope |
| --- | --- | --- |
| A1 PWA | Complete | Manifest, maskable icon, offline shell, install/update controls and bounded authenticated share target passed configured CI on 5325fa5. Real multipart share succeeded and the Drive file was visible at b0c8ab68; its browser assertion targeted the wrong element role and is corrected in the follow-up. Install-prompt and full browser run need fresh confirmation. Native Android share and iOS installation Untested. |
| A2 Optimistic UI | Partial | Photos favourite, album and Trash rollback; Notes offline queue and failure rollback; Drive move/restore; Sheets metadata and Reminders rollback. This follow-up adds confirmed create/edit/delete Undo for Notes, Sheets and Reminders with revision guards; local Reminders, Notes and Sheets Chromium fixture scenarios passed. Drive copy/star/share and full cross-app acceptance pending. |
| A3 Command palette | Complete | Owner-scoped search and actions, keyboard selection, focus restoration and localized shortcut help; configured Chromium acceptance passed at f353247. Native assistive-tech device verification Untested. |
| A4 Localization | Partial | Palette/loading and shortcut labels have EN/HI/Hinglish key parity; broader application copy and native review pending. |
| A5 Media queue | Complete | Persistent leased jobs, retries, backfill/pause and WebP processing; FFmpeg poster and preview jobs with cancellation. Interrupted jobs retry from the original; real CI worker termination and recovery verified. One job at a time, bounded preview sizes; physical 4 GiB laptop performance Untested. See item 1. |
| A6 Progressive gallery | Partial | Windowed grid with bounded decoded-placeholder cache; incremental recent preview, cached date headers and same-account timeline restoration. Synthetic 20k first paint improved to 629 ms; p95 frame interval remains above 16.7 ms, and catalog metadata still accumulates. |
| A7 Resumable upload | Complete | Real 2 GiB HTTP interruption, API restart, 256 part receipts and full download digest verified in CI. Expired multipart cleanup passed in Docker integration. |
| A8 WebDAV | Partial | Scoped RFC 4918 Class 1 basic, copymove, props and http litmus suites and actual rclone passed at 5325fa5. New representative client HTTP fixtures passed the Docker API suite at b0c8ab68. Class 2 locks, case-sensitive names and actual vendor app verification remain outside scope. |
| A9 Installer | Partial | Disposable CI f353247 passed actual Docker dry run, install, re-run and stop, plus missing Docker, port conflict and PowerShell dry-run paths. Real Windows installation, QR and Windows storage selection remain Untested or pending. |
| A10 Health | Partial | Admin banners, scheduled mock-tested provider delivery, cooldown/retry and test actions. Added saved disk, backup, queue and SMART temperature thresholds and opt-in database integrity report. Policy/report unit tests and actual PostgreSQL integrity CI passed at b0c8ab68. Live providers and automatic update availability detection pending. |
| A11 Sessions | Complete | Device labels, last seen, revoke others, activity CSV/JSON export and export-confirmed archive retention. Disposable PostgreSQL retention fixture passed at f353247; unconfirmed logs are protected. Local Vault decryption is not observable. |
| A12 E2E | Partial | Full configured Chromium and Docker integration passed at 5325fa5. Expanded Notes, Sheets, Reminders, PWA and host recovery fixtures require current-head CI; requested full app and native acceptance matrix remains incomplete. |
| B1 HTTPS | Untested | Caddy overlay and setup guide; certificate issuance needs a real domain. |
| B2 Tailscale | Untested | Host-client workflow documented; account and network test required. |
| B3 Tunnel | Untested | Share-only proxy and optional tunnel overlay; real account/domain/rate rules pending. |
| B4 Storage | Untested | Opt-in fresh-project binding and installer prompts; real SSD/HDD validation pending. |
| B5 Power | Untested | Power recovery guidance and automated API/worker restart tests pass; physical BIOS AC recovery, UPS and power-cut tests need real hardware. |
| B6 SMART | Untested | Mock smartctl parsing/threshold, sanitized report and mock dispatcher tests; real USB bridge and live notification delivery need hardware/account. |
| B7 Restic | Partial | Real disposable MinIO/PostgreSQL backup and restore passed at 5325fa5, as did all six host queue claim/finish actions. New actual host-bridge backup/check/list/full and selected recovery CI requires confirmation. Live-workspace import and real offsite accounts remain pending. |
| B8 Update | Complete | Actual queued healthy/broken Docker update, isolated snapshot recovery, cached image, exact file digest and receipt reconciliation passed at b0c8ab68 (145 s synthetic drill). Physical server rollback Untested. |
| C1 Guides | Complete | All requested guide topics included in English, selected Hindi/Hinglish summaries; no real hardware screenshots supplied. |
| C2 README | Complete | Three READMEs and changelog updated; public downloads unchanged. |
| C3 Website | Complete | English/Hindi/Hinglish candidate pages and guide copy updated; Website checks passed at 5325fa5. Current copy passed all six Lighthouse runs at b0c8ab68 with 100/100 in all categories, CLS 0; production deployment Untested until maintainer merge. |

## Additional acceptance criteria

| Item | Status | Evidence and open work |
| --- | --- | --- |
| 1 Video | Complete | Real worker-kill/retry CI passed: 42,073,885-byte synthetic 1080p input, two attempts, 53 s recovery, original digest preserved. Local corrupt/cancel/missing-tool checks passed; synthetic short preview 19,291 bytes from 1,003,179 bytes. Physical hardware Untested. |
| 2 Gallery | Partial | Synthetic local Chromium (4× CPU): 5k/20k first paint 704.1/629.0 ms, complete catalog 1601.2/2677.9 ms, peak 65/65 tiles, frame median 16.75/16.95 ms, p95 30.4/33.7 ms, sampled process RSS 490.6/519.8 MiB. Default timeline restore passed. 60 fps p95 and bounded total metadata remain unmet. |
| 3 Optimistic changes | Partial | Photos rollback and Undo, Notes offline queue, Drive move/restore, Reminders and Sheets failure rollback. Added identity-preserving revision-guarded Undo for Notes, Sheets and Reminders; local Reminders, Notes and Sheets Chromium fixture scenarios passed. Drive copy/star/share and exact full matrix pending. |
| 4 WebDAV | Partial | Actual rclone and four scoped Class 1 litmus suites passed at 5325fa5. Added representative client HTTP fixtures for five app families; no claim that those apps were run. Locks and case-sensitive names unsupported. |
| 5 Alerts and retention | Partial | Export-confirmed SQL retention, mock Telegram/SMTP/HTTPS delivery, retry/cooldown and in-app test action. Added four admin thresholds and opt-in PostgreSQL integrity check; local unit and actual PostgreSQL integrity CI passed at b0c8ab68, live providers pending. |
| 6 Workspace recovery | Partial | Real disposable MinIO/Postgres and Restic backup/restore passed at 5325fa5. Added host-bridge backup/check/list/full/selected recovery and checksum CI; current run pending. Live restore import and real R2/B2 remain unverified. |
| 7 Update rollback | Complete | Actual queued healthy/broken synthetic candidate update, isolated rollback, restored digest and recovery receipt reconciliation passed at b0c8ab68 (145 s). Real server Untested. |
| 8 Acceptance | Partial | Configured Chromium, Docker integration, migration, client checks passed at 5325fa5. New acceptance cases for PWA share, Notes, Reminders, Sheets and recovery added; current CI and full requested matrix pending. |

Current verified checkpoint: 5325fa5 completed all seven workflows (CI, Historical migration, Flutter, Development beta, CodeQL, Repository hygiene and Website checks). The PostgreSQL host capability claim regression was fixed with explicit boolean types; all six action lifecycles passed a local PostgreSQL-compatible engine and CI. Follow-up b0c8ab68 passed the real Docker API suite, PostgreSQL integrity and archive retention, installer, actual queued rollback, independent HTTP/video recovery, CodeQL, hygiene, historical migration, Flutter and Website checks. Chromium stopped on a file-role assertion even though multipart share succeeded and the file was present. The test now asserts the download link and its exact bytes. Subsequent browser, litmus and new MinIO bridge stages were not run on that head. Development beta was queued when inspected. Local production build, ESLint, 67 Node tests, 26 targeted Python tests, and three application Chromium fixture scenarios passed. Four production npm audits returned zero vulnerabilities. Synthetic browser measurements above used a fixture catalog, not production usage.

Earlier local checks: production build and ESLint pass, 61 Node tests passed (0 failed, 0 skipped), five Python schedule/notification tests passed, four production npm audits reported zero vulnerabilities. ShellCheck passed (zero findings on installer, update, SMART and backup shell scripts); 13 update controller tests passed. New source still needs Actions verification. Static website checks verified 1,603 local destinations and 70 canonical pages, two visual-asset tests and Markdown lint passed. All six local Lighthouse homepage runs (English, Hindi, Hinglish; mobile and desktop) scored 100 performance, 100 accessibility, 100 best practices, 100 SEO and CLS 0; this is not live-site evidence. The 2 GiB upload simulation resumed after 230 of 256 chunks. CI head 910fa4d passed the real 2 GiB HTTP recovery: 2,147,483,648 bytes, 256 parts, disconnect after 230, API restart, exact full download digest, 41 s. The separate video restart test passed with two attempts and 53 s recovery. Check the current commit's Actions results separately. Prior head c9c6853: six of seven PR workflows succeeded; Website checks stopped at Python dependency installation, before Lighthouse. Head 910fa4d subsequently passed Website checks, CodeQL, hygiene, installer and the dedicated real HTTP/media job (two tests, zero failures). Its full browser suite exposed a timing race: the optimistic favourite label rendered before the busy dialog could close. The browser test now waits for the confirmed mutation and enabled close control, without sleeps or retries. Baseline 3e6ea92 subsequently passed all seven PR workflows (CI, Historical migration, Flutter, Development beta, CodeQL, Repository hygiene, Website checks). First follow-up head 6a96ad8 passed CodeQL, Repository hygiene and Website checks; other workflows were still running when the next batch was prepared. Current changes must be verified separately. The #128 head 6df9148 is an ancestor (33 commits ahead, zero behind at that checkpoint).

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
