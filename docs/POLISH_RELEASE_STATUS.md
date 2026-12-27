# Polish source candidate: verification status

The branch prepares a minor-version candidate, not a new published download. Keep an independent backup. The following is a progress record, not an assertion that the whole checklist is complete.

| Item | Status | Evidence and remaining scope |
| --- | --- | --- |
| A1 PWA | Partial | Manifest, maskable icon, offline shell, install/update controls, authenticated bounded share target. Native Android share and iOS installation Untested. |
| A2 Optimistic UI | Partial | Loading skeletons, error boundaries and rollback for folder edits, Sheets metadata and Reminders. Photos favourite and album membership update optimistically with Undo; bulk Trash restores unconfirmed items. Notes rejected create/edit/delete roll back to last confirmed state while preserving local draft; queued transport failures still sync on reconnect. Drive move/restore optimistic rollback and targeted Chromium fixtures added. Cross-app Undo and failure coverage pending. |
| A3 Command palette | Complete | Owner-scoped search and actions, keyboard selection, focus restoration and localized shortcut help; configured Chromium acceptance passed at f353247. Native assistive-tech device verification Untested. |
| A4 Localization | Partial | Palette/loading and shortcut labels have EN/HI/Hinglish key parity; broader application copy and native review pending. |
| A5 Media queue | Complete | Persistent leased jobs, retries, backfill/pause and WebP processing; FFmpeg poster and preview jobs with cancellation. Interrupted jobs retry from the original; real CI worker termination and recovery verified. One job at a time, bounded preview sizes; physical 4 GiB laptop performance Untested. See item 1. |
| A6 Progressive gallery | Partial | Windowed grid, two WebP sizes, bounded decoded-placeholder cache, stable memoized tiles, adaptive scroll buckets and same-account default timeline restoration. All metadata still accumulates; p95 frame target remains unmet. See item 2. |
| A7 Resumable upload | Complete | Real 2 GiB HTTP interruption, API restart, 256 part receipts and full download digest verified in CI. Expired multipart cleanup passed in Docker integration. |
| A8 WebDAV | Partial | Scoped RFC 4918 Class 1 basic, copymove, props and http litmus suites and actual rclone passed at f353247. Bounded recursive COPY, custom properties and conditional uploads implemented. Class 2 locks, case-sensitive names and vendor-specific client validation remain outside verified scope. |
| A9 Installer | Partial | Disposable CI f353247 passed actual Docker dry run, install, re-run and stop, plus missing Docker, port conflict and PowerShell dry-run paths. Real Windows installation, QR and Windows storage selection remain Untested or pending. |
| A10 Health | Partial | Admin banners, optional Linux host notification dispatcher with mock delivery, cooldown/retry and test command. New opt-in host-connected in-app test action; provider configuration stays local. Real delivery, full integrity/SMART validation pending. |
| A11 Sessions | Complete | Device labels, last seen, revoke others, activity CSV/JSON export and export-confirmed archive retention. Disposable PostgreSQL retention fixture passed at f353247; unconfirmed logs are protected. Local Vault decryption is not observable. |
| A12 E2E | Partial | Full configured Chromium and Docker integration passed at f353247 after waiting for confirmed optimistic mutations. Full requested acceptance matrix and fresh head integration remain pending. |
| B1 HTTPS | Untested | Caddy overlay and setup guide; certificate issuance needs a real domain. |
| B2 Tailscale | Untested | Host-client workflow documented; account and network test required. |
| B3 Tunnel | Untested | Share-only proxy and optional tunnel overlay; real account/domain/rate rules pending. |
| B4 Storage | Untested | Opt-in fresh-project binding and installer prompts; real SSD/HDD validation pending. |
| B5 Power | Untested | Power recovery guidance and automated API/worker restart tests pass; physical BIOS AC recovery, UPS and power-cut tests need real hardware. |
| B6 SMART | Untested | Mock smartctl parsing/threshold, sanitized report and mock dispatcher tests; real USB bridge and live notification delivery need hardware/account. |
| B7 Restic | Partial | Real disposable MinIO/PostgreSQL backup and restore passed at f353247. New opt-in admin schedule, backup/check/list and full/selected recovery to a fresh host directory. Live-workspace import, real offsite accounts and new host integration verification pending. |
| B8 Update | Partial | Real Docker healthy/broken update and separate-project snapshot rollback digest passed at f353247. Added opt-in prepared-update admin action; host queue integration and physical server drill pending. |
| C1 Guides | Complete | All requested guide topics included in English, selected Hindi/Hinglish summaries; no real hardware screenshots supplied. |
| C2 README | Complete | Three READMEs and changelog updated; public downloads unchanged. |
| C3 Website | Partial | Updated English/Hindi/Hinglish homepage candidate status, existing setup and guide copy. Fresh website checks pending; live deployment requires merge. |

## Additional acceptance criteria

| Item | Status | Evidence and open work |
| --- | --- | --- |
| 1 Video | Complete | Real worker-kill/retry CI passed: 42,073,885-byte synthetic 1080p input, two attempts, 53 s recovery, original digest preserved. Local corrupt/cancel/missing-tool checks passed; synthetic short preview 19,291 bytes from 1,003,179 bytes. Physical hardware Untested. |
| 2 Gallery | Partial | Synthetic Chromium (4× CPU throttle) on 5k/20k: p95 22.8/25.5 ms, median 16.8/16.85 ms, peak 65 tiles, sampled browser RSS 484.7/516.6 MiB. Timeline restoration passed. 60 fps p95 target not met; metadata still accumulates. Additional cached viewport optimization pending retest. |
| 3 Optimistic changes | Partial | Photos favourites/albums/Trash rollback and Undo fixtures; Notes rejection rollback with local draft, Drive optimistic move/restore. Configured Chromium passed at f353247; cross-app Undo and failure matrix still incomplete. |
| 4 WebDAV | Partial | Actual rclone and four Class 1 litmus suites passed at f353247. Namespace-aware custom properties, atomic updates, bounded recursive collection copies, UTF-8 and chunked PUT fixtures. No Class 2 locks, case-sensitive names or actual vendor app devices verified. |
| 5 Alerts and retention | Partial | Export-confirmed SQL retention passed disposable CI. Mock Telegram/SMTP/HTTPS notifications, retry/cooldown and fixed test messages. Added opt-in in-app host test action; live credentials, delivery, threshold/integrity coverage remain pending. |
| 6 Workspace recovery | Partial | Real disposable MinIO/Postgres and Restic backup/restore passed at f353247. New admin host operations for schedule, backup now, check, snapshot list and verified full/selected export into a fresh directory. Selective live import and R2/B2 physical/account test pending; new integration tests pending. |
| 7 Update rollback | Partial | Real disposable Docker healthy/broken update rollback and data integrity passed at f353247. Added queued prepared update from administrator panel, with recovery receipt retained on host; fresh integration and physical server drill pending. |
| 8 Acceptance | Partial | Configured Chromium E2E, Docker integration, migration and client tests passed at f353247. New host operations fixtures added; full requested app/PWA/recovery coverage and fresh Actions run pending. |

Current checkpoint: f353247 completed CI verification, the independent real HTTP/media recovery, installer and Docker rollback jobs, CodeQL, hygiene, historical migration, Flutter and Website checks. Development beta was queued at the last observation. This follow-up adds host operations and gallery improvements; its tests must be evaluated on the new head.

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
