# Polish source candidate: verification status

The branch prepares a minor-version candidate, not a new published download. Keep an independent backup. The following is a progress record, not an assertion that the whole checklist is complete.

| Item | Status | Evidence and remaining scope |
| --- | --- | --- |
| A1 PWA | Complete | Configured Chromium at 149b6060 passed install prompt, offline shell, authenticated share target and exact Drive download. Native installs Untested. |
| A2 Optimistic UI | Partial | 149b6060 Chromium passed Photos rollback/Undo, Notes offline queue and rollback, Sheets metadata and Reminders Undo. Drive copy, persistent stars, share/revoke and guarded Undo now implemented; local build, lint and Node tests passed, new API/Chromium scenarios await current-head CI. |
| A3 Command palette | Complete | Owner-scoped search and actions, keyboard selection, focus restoration and localized shortcut help; configured Chromium acceptance passed at f353247. Native assistive-tech device verification Untested. |
| A4 Localization | Partial | EN/HI/Hinglish palette and more than 180 common workspace labels, including the Sheets outer toolbar, are implemented. Local key parity, build and tests pass; new browser language tests pending. Vendor grid and some explanatory/error copy remain English. Native review Untested. |
| A5 Media queue | Complete | Persistent leased jobs, retries, backfill/pause and WebP processing; FFmpeg poster and preview jobs with cancellation. Interrupted jobs retry from the original; real CI worker termination and recovery verified. One job at a time, bounded preview sizes; physical 4 GiB laptop performance Untested. See item 1. |
| A6 Progressive gallery | Partial | Windowed gallery, scroll restoration, month/year headers and bounded decoded placeholders. New synthetic local 4× CPU results: 5k/20k peak 55/55 tiles, p95 24.5/23.9 ms, 168/168 gallery DOM nodes, sampled RSS 472.3/502.4 MiB. Repeated metadata pooling is bounded but the complete metadata catalog still grows with library size; 16.7 ms target not met. |
| A7 Resumable upload | Complete | Real 2 GiB HTTP interruption, API restart, 256 part receipts and full download digest verified in CI. Expired multipart cleanup passed in Docker integration. |
| A8 WebDAV | Partial | 149b6060 core CI passed actual rclone, four scoped Class 1 litmus suites and representative client fixtures. New optional exact-case lookup is implemented and local build/tests passed; Docker assertions await CI. Case-only sibling duplicates remain disallowed for Drive/Windows compatibility, optional Class 2 locks not supported. Real vendor apps Untested. |
| A9 Installer | Partial | Linux installer and rollback fixture passed. Windows guarded storage selection, port/Docker checks and re-run/stop scripts added. Runner exposed a mock scope error at 8067988; fixed, awaiting Windows runner. Physical Windows/HDD install Untested. |
| A10 Health | Complete | Mock provider delivery, retry and cooldown, in-app alert and policy settings, actual PostgreSQL integrity check previously passed. Added opt-in scheduled integrity and notify-only release detection; local summary and schedule tests, build and lint pass. Real provider delivery and published-feed reachability Untested. |
| A11 Sessions | Complete | Device labels, last seen, revoke others, activity CSV/JSON export and export-confirmed archive retention. Disposable PostgreSQL retention fixture passed at f353247; unconfirmed logs are protected. Local Vault decryption is not observable. |
| A12 E2E | Partial | 149b6060 configured Chromium and Docker integration passed. Additional real WebDAV-visible/video preview, Drive rollback, language and mocked admin backup/health UI scenarios added; latest CI pending. Native acceptance Untested. |
| B1 HTTPS | Untested | Caddy overlay and setup guide; certificate issuance needs a real domain. |
| B2 Tailscale | Untested | Host-client workflow documented; account and network test required. |
| B3 Tunnel | Untested | Share-only proxy and optional tunnel overlay; real account/domain/rate rules pending. |
| B4 Storage | Untested | Opt-in fresh-project binding and installer prompts; real SSD/HDD validation pending. |
| B5 Power | Untested | Power recovery guidance and automated API/worker restart tests pass; physical BIOS AC recovery, UPS and power-cut tests need real hardware. |
| B6 SMART | Untested | Mock smartctl parsing/threshold, sanitized report and mock dispatcher tests; real USB bridge and live notification delivery need hardware/account. |
| B7 Restic | Partial | 149b6060 real host-bridge MinIO backup/check/list/full and selective recovery passed, restored 124-object PostgreSQL catalog/digests. New guarded fresh Compose import restores verified objects/DB and checks login/download; local guard test passed, full new Docker recovery CI pending. R2/B2 Untested. |
| B8 Update | Complete | Actual queued healthy/broken Docker update, isolated snapshot recovery, cached image, exact file digest and receipt reconciliation passed at b0c8ab68 (145 s synthetic drill). Physical server rollback Untested. |
| C1 Guides | Complete | All requested guide topics included in English, selected Hindi/Hinglish summaries; no real hardware screenshots supplied. |
| C2 README | Complete | English/Hindi/Hinglish READMEs and changelog updated with verified checkpoint and follow-up limitations; public downloads unchanged. |
| C3 Website | Complete | English/Hindi/Hinglish candidate copy updated; previous six Lighthouse runs at b0c8ab68 were 100 across all categories, CLS 0. Current website checks pending; live deployment Untested until merge. |

## Additional acceptance criteria

| Item | Status | Evidence and open work |
| --- | --- | --- |
| 1 Video | Complete | Real worker-kill/retry CI passed: 42,073,885-byte synthetic 1080p input, two attempts, 53 s recovery, original digest preserved. Local corrupt/cancel/missing-tool checks passed; synthetic short preview 19,291 bytes from 1,003,179 bytes. Physical hardware Untested. |
| 2 Gallery | Partial | Local synthetic Chromium 4× CPU: 5k first paint 500.4 ms, full catalog 1341.9 ms, p95 24.5 ms, peak 55 tiles, RSS 472.3 MiB; 20k first paint 496.0 ms, full catalog 2232.3 ms, p95 23.9 ms, peak 55 tiles, RSS 502.4 MiB. Both runs peaked at 168 gallery DOM nodes and passed the 1,000-node/1 GiB browser RSS guards. Scroll restoration passed. Total metadata grows; strict p95 remains unmet. |
| 3 Optimistic changes | Partial | 149b6060 configured Notes, Sheets, Reminders and Photos Chromium flows passed. Drive server-side copy/star/share and revision-guarded undo/rollback implemented and local build/lint/tests passed; new Docker/Chromium tests pending. |
| 4 WebDAV | Partial | Actual rclone and four scoped Class 1 litmus suites passed at 149b6060. Optional exact-case mode added; fresh Docker tests pending. Case-only sibling names and optional locks not supported; real vendor apps Untested. |
| 5 Alerts and retention | Complete | Export-confirmed retention, mock Telegram/SMTP/HTTPS delivery, retry/cooldown, configurable thresholds and opt-in weekly DB integrity and daily notify-only update checks. Local schedule/report tests pass; actual PostgreSQL check passed previously. Live providers Untested. |
| 6 Workspace recovery | Partial | 149b6060 actual host bridge performed MinIO backup/check/list/full/selective recovery and compared 124 original objects. New isolated fresh-project importer with per-object digest, DB and application login/download verification added; local guards tested, Docker CI pending. Real R2/B2 Untested. |
| 7 Update rollback | Complete | Actual queued healthy/broken synthetic candidate update, isolated rollback, restored digest and recovery receipt reconciliation passed at b0c8ab68 (145 s). Real server Untested. |
| 8 Acceptance | Partial | Core CI at 149b6060 passed 4/4 jobs, 67 Node, 18 MCP, 17 API, persistence and restore tests, configured Chromium and client checks. New local build/lint and 70 Node tests passed, new Docker/Chromium/Windows cases awaiting CI. |

Latest verified core checkpoint: 149b6060 passed all four CI jobs, including 67 Node, 18 MCP, 17 Docker API, one persistence and one restore test, with no failures/skips in those test suites; configured Chromium, rclone, four Class 1 litmus suites and actual host-connected MinIO recovery (124 objects) passed. CodeQL, hygiene, website, Flutter and historical migration passed. The development beta macOS desktop job was cancelled, so this is not a seven-workflow green checkpoint. Earlier 5325fa5 remains the verified 7/7 checkpoint.

The follow-up local production build, lint and 70 Node tests (zero failed/skipped), focused Python schedule/recovery guard tests, and local Chromium synthetic gallery 5k/10k/20k runs passed the DOM, memory and restoration assertions. The strict 60 fps frame-p95 target failed. At 8067988 the real rollback, installer-verification and resumable-http jobs passed, but Windows installer fixture failed due to PowerShell scope and the hygiene scan flagged a harmless test field named like a credential. The mock scope and test-field name were corrected without relaxing the scanner; local hygiene passed. The real Chromium run also found an Undo toast intercepting mobile file actions. The toast was moved into the layout, with follow-up UI checks pending. Current-head CI must be checked separately. No new release, merge, or deployment is claimed.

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
