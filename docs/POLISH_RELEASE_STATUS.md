# Polish source candidate: verification status

The branch prepares a minor-version candidate, not a new published download. Keep an independent backup. The following is a progress record, not an assertion that the whole checklist is complete.

| Item | Status | Evidence and remaining scope |
| --- | --- | --- |
| A1 PWA | Partial | Manifest, maskable icon, offline shell, install/update controls, authenticated bounded share target. Native Android share and iOS installation Untested. |
| A2 Optimistic UI | Partial | Loading skeletons, error boundaries and rollback for folder edits, Sheets metadata and Reminders. Photos favourite and album membership update optimistically with Undo; bulk Trash restores unconfirmed items. Notes rejected create/edit/delete roll back to last confirmed state while preserving local draft; queued transport failures still sync on reconnect. Drive move/restore optimistic rollback and targeted Chromium fixtures added. Cross-app Undo and failure coverage pending. |
| A3 Command palette | Partial | Real owner-scoped search and actions; accessible combobox/listbox selection, active descendant, focus restoration and localized shortcut help added. Expanded Chromium fixture pending candidate CI; assistive-tech/device verification pending. |
| A4 Localization | Partial | Palette/loading and shortcut labels have EN/HI/Hinglish key parity; broader application copy and native review pending. |
| A5 Media queue | Complete | Persistent leased jobs, retries, backfill/pause and WebP processing; FFmpeg poster and preview jobs with cancellation. Interrupted jobs retry from the original; real CI worker termination and recovery verified. One job at a time, bounded preview sizes; physical 4 GiB laptop performance Untested. See item 1. |
| A6 Progressive gallery | Partial | Two WebP sizes, real BlurHash placeholders and a windowed grid. Bounded decoded-placeholder cache, fewer scroll updates and same-account default timeline scroll restore. Metadata still accumulates. See item 2. |
| A7 Resumable upload | Complete | Real 2 GiB HTTP interruption, API restart, 256 part receipts and full download digest verified in CI. Expired multipart cleanup passed in Docker integration. |
| A8 WebDAV | Partial | Dedicated scoped upload folder, expiring app passwords, listing, PUT/GET/HEAD, single range, Trash. File MOVE and COPY, ETags. Unknown-length PUT staged in bounded temporary storage, with cleanup and concurrency tests. No locks or full property support. HTTP candidate CI pending; actual third-party apps beyond rclone Untested. |
| A9 Installer | Partial | POSIX guided local/Caddy/Tailscale modes, dry run and safe stop; basic PowerShell setup. Actual Docker dry run, install, re-run and stop passed at 3e6ea92. Port conflict/missing Docker and Windows PowerShell dry-run fixtures added, pending CI. QR and Windows storage selection pending. |
| A10 Health | Partial | Admin-only health summaries, optional drive and backup reports; backup schedule status, overdue/failed backup banner; opt-in host Telegram/SMTP/HTTPS notification dispatcher, cooldown, retry and test command with mock tests. In-app settings/test, actual provider delivery, host SMART and full database integrity check pending. |
| A11 Sessions | Partial | Coarse device label, last seen, revoke others and activity export. Authenticated Vault-envelope download requests logged without filenames or contents; local decryption cannot be observed. Opt-in archive and retention. Fixed-schema CSV and JSON exports for recent and archived activity; opt-in day/count pruning of explicitly export-confirmed archived rows added. PostgreSQL integration fixture pending CI. Unconfirmed logs are intentionally retained. |
| A12 E2E | Partial | Previous exact head 3e6ea92: full configured Chromium, historical migrations and Docker integration passed. Expanded tests pending candidate CI; full requested coverage still pending. |
| B1 HTTPS | Untested | Caddy overlay and setup guide; certificate issuance needs a real domain. |
| B2 Tailscale | Untested | Host-client workflow documented; account and network test required. |
| B3 Tunnel | Untested | Share-only proxy and optional tunnel overlay; real account/domain/rate rules pending. |
| B4 Storage | Untested | Opt-in fresh-project binding and installer prompts; real SSD/HDD validation pending. |
| B5 Power | Untested | Power recovery guidance and automated API/worker restart tests pass; physical BIOS AC recovery, UPS and power-cut tests need real hardware. |
| B6 SMART | Untested | Mock smartctl parsing/threshold, sanitized report and mock dispatcher tests; real USB bridge and live notification delivery need hardware/account. |
| B7 Restic | Partial | Portable verified mirror wrapper and cold workspace snapshot; explicit retention preview/apply tested with a disposable Restic repository; online logical export, host-side recurring daily backup and weekly check with status dashboard added. In-app controls/selective restoration pending. See item 6. |
| B8 Update | Partial | Explicit snapshot rollback can recover into a separate Compose project, keeping candidate volumes intact. Controller tests and real synthetic healthy/broken Docker rollback passed at 3e6ea92; in-app update integration pending. |
| C1 Guides | Complete | All requested guide topics included in English, selected Hindi/Hinglish summaries; no real hardware screenshots supplied. |
| C2 README | Complete | Three READMEs and changelog updated; public downloads unchanged. |
| C3 Website | Partial | Existing server, FAQ and localized guides updated; live deployment requires merge. |

## Additional acceptance criteria

| Item | Status | Evidence and open work |
| --- | --- | --- |
| 1 Video | Complete | Real worker-kill/retry CI passed: 42,073,885-byte synthetic 1080p input, two attempts, 53 s recovery, original digest preserved. Local corrupt/cancel/missing-tool checks passed; synthetic short preview 19,291 bytes from 1,003,179 bytes. Physical hardware Untested. |
| 2 Gallery | Partial | Synthetic browser scroll with 4× CPU throttling, 50 mounted tiles peak. 5k and 20k p95 frame intervals 59.1 and 66.3 ms, browser RSS 473.7 and 493.1 MiB. Misses 60 fps. Repeat synthetic Chromium benchmark after render changes: 5k/20k at 4× CPU throttle, p95 25.3/23.0 ms, peak 50 tiles, sampled summed browser RSS 518.0/553.4 MiB. Default timeline scroll restoration also passed. Improved frame interval but still below 60 fps; memory increased and metadata remains accumulated. |
| 3 Optimistic changes | Partial | Browser fixtures for Sheets and Reminders. Photos favourite/album/Trash rollback and favourite/album Undo pass a local Chromium fixture test and two unit tests. Notes offline sync already CI tested; rejected create/edit/delete and Drive move/restore rollback have new fixtures and unit tests. Other Drive/Notes Undo and full app matrix pending. |
| 4 WebDAV | Partial | Seven local tests and real rclone round trip passed in CI at c9c6853. Bounded chunked PUT, empty PUT and unsupported MKCOL body handling added with unit and HTTP fixtures. Full litmus, arbitrary properties, recursive COPY and other client validation outstanding. |
| 5 Alerts and retention | Partial | Admin banners, hourly archive batches and JSON export. Added fixed-schema CSV for recent/archived activity (2 unit tests). Export-gated archive pruning and failed backup status added. New SQL fixture verifies unconfirmed records are protected. Host scheduler delivers fixed alerts via Telegram, SMTP and HTTPS webhook with per-provider cooldown and retry; mock tests passed. In-app provider configuration and real delivery pending. |
| 6 Workspace recovery | Partial | Two local tests using synthetic data and real Restic, including corruption rejection. CI c9c6853 restored disposable MinIO/Postgres catalog and verified 35 objects; cold full-project restore passed. Linux host scheduling and weekly check with lock, retry status and mounted-drive guard added; dashboard displays sanitized status. Two scheduler unit tests pass. In-app scheduling, selective import and real R2/B2 outstanding. |
| 7 Update rollback | Partial | Thirteen installer/controller checks using simulated commands pass. Opt-in snapshot rollback recovers using a separate project and cached images; leaves failed candidate stopped. Real Docker synthetic healthy/broken image test and matching data digest passed on 3e6ea92. In-app integration and physical server drill pending. |
| 8 Acceptance | Partial | Browser flows and artifact collection in CI. Full interruption, collaboration, PWA and recovery coverage still pending. |

Latest local checks: production build and ESLint pass, 61 Node tests passed (0 failed, 0 skipped), five Python schedule/notification tests passed, four production npm audits reported zero vulnerabilities. ShellCheck passed (zero findings on installer, update, SMART and backup shell scripts); 13 update controller tests passed. New source still needs Actions verification. Static website checks verified 1,603 local destinations and 70 canonical pages, two visual-asset tests and Markdown lint passed. All six local Lighthouse homepage runs (English, Hindi, Hinglish; mobile and desktop) scored 100 performance, 100 accessibility, 100 best practices, 100 SEO and CLS 0; this is not live-site evidence. The 2 GiB upload simulation resumed after 230 of 256 chunks. CI head 910fa4d passed the real 2 GiB HTTP recovery: 2,147,483,648 bytes, 256 parts, disconnect after 230, API restart, exact full download digest, 41 s. The separate video restart test passed with two attempts and 53 s recovery. Check the current commit's Actions results separately. Prior head c9c6853: six of seven PR workflows succeeded; Website checks stopped at Python dependency installation, before Lighthouse. Head 910fa4d subsequently passed Website checks, CodeQL, hygiene, installer and the dedicated real HTTP/media job (two tests, zero failures). Its full browser suite exposed a timing race: the optimistic favourite label rendered before the busy dialog could close. The browser test now waits for the confirmed mutation and enabled close control, without sleeps or retries. Baseline 3e6ea92 subsequently passed all seven PR workflows (CI, Historical migration, Flutter, Development beta, CodeQL, Repository hygiene, Website checks). First follow-up head 6a96ad8 passed CodeQL, Repository hygiene and Website checks; other workflows were still running when the next batch was prepared. Current changes must be verified separately. The #128 head 6df9148 is an ancestor (33 commits ahead, zero behind at that checkpoint).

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
