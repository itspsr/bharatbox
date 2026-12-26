# Polish source candidate: verification status

The branch prepares a minor-version candidate, not a new published download. Keep an independent backup. The following is a progress record, not an assertion that the whole checklist is complete.

| Item | Status | Evidence and remaining scope |
| --- | --- | --- |
| A1 PWA | Partial | Manifest, maskable icon, offline shell, install/update controls, authenticated bounded share target. Native Android share and iOS installation Untested. |
| A2 Optimistic UI | Partial | Loading skeletons, error boundaries and optimistic folder creation, rename and move to Trash with rollback; other apps and bulk mutations need broader coverage. |
| A3 Command palette | Partial | Real owner-scoped search, navigation, shortcut help and actions; full accessibility/device regression pending. |
| A4 Localization | Partial | New palette/loading strings have EN/HI/Hinglish key parity; broader copy and native review pending. |
| A5 Media queue | Partial | Persistent leased jobs, retries, backfill/pause and WebP processing; background video transcoding and real upload UI benchmark pending. |
| A6 Progressive gallery | Partial | Two WebP sizes, real BlurHash placeholders and progressive 120-tile batches. Fully windowed virtualization remains pending. |
| A7 Resumable upload | Partial | Existing chunk protocol and new durable completion receipts; synthetic 2 GiB simulation passed, real restart/network transfer pending. |
| A8 WebDAV | Partial | Dedicated scoped upload folder, expiring app passwords, listing, PUT/GET/HEAD, single range, Trash. No MOVE/COPY/LOCK. Third-party apps Untested. |
| A9 Installer | Partial | POSIX guided local/Caddy/Tailscale modes, dry run and safe stop; basic PowerShell setup. Actual Docker/Windows tests, QR and Windows storage selection pending. |
| A10 Health | Partial | Admin-only health summaries, optional drive and backup reports; no actual host SMART or alert delivery, full database integrity check pending. |
| A11 Sessions | Partial | Coarse device label, last seen, revoke others and activity export. Authenticated Vault-envelope download requests logged without filenames or contents; local decryption cannot be observed. IP ranges and retention pending. |
| A12 E2E | Partial | New integration/browser fixtures added to CI; full end-to-end migration and real Docker checks pending. |
| B1 HTTPS | Untested | Caddy overlay and setup guide; certificate issuance needs a real domain. |
| B2 Tailscale | Untested | Host-client workflow documented; account and network test required. |
| B3 Tunnel | Untested | Share-only proxy and optional tunnel overlay; real account/domain/rate rules pending. |
| B4 Storage | Untested | Opt-in fresh-project binding and installer prompts; real SSD/HDD validation pending. |
| B5 Power | Partial | Power recovery guidance, existing restart behavior; real UPS/power-cut test pending. |
| B6 SMART | Partial | Mock smartctl parsing/threshold and sanitized report; real USB bridge and alert delivery pending. |
| B7 Restic | Partial | Portable verified mirror wrapper and cold workspace snapshot; explicit retention preview/apply tested with a disposable Restic repository; unattended scheduling, offsite and online workspace backup pending. |
| B8 Update | Partial | Dry-run and explicit compatible rollback script; no automatic database rollback; real Compose test pending. |
| C1 Guides | Complete | All requested guide topics included in English, selected Hindi/Hinglish summaries; no real hardware screenshots supplied. |
| C2 README | Complete | Three READMEs and changelog updated; public downloads unchanged. |
| C3 Website | Partial | Existing server, FAQ and localized guides updated; live deployment requires merge. |

Local software evidence from the candidate: 35 unit tests, lint and production build passed. Installer/SMART Python fixtures: 5 passed. Synthetic 2 GiB logical input: 256 chunks, simulated drop after 230, retry transmitted 26 remaining chunks and verified each hash (7.13 seconds; peak RSS 251 MiB). In-process 500 synthetic image thumbnail and BlurHash benchmark: 26.69 seconds, 18.73 images/sec, 134 MiB peak RSS, event-loop p95 12.89 ms. These are not real network, physical-device, full-system or UI frame-rate measurements.

Review the PR checks before merging; never remove existing volumes to recover a failed deployment. No release tag or live deployment is part of this PR.

Additional local checks: 4 MCP, 13 portable, 21 recovery/media/maintenance, 4 AI and 19 desktop tests passed; production dependency audits of all four npm projects reported zero vulnerabilities. ShellCheck and tracked-secret hygiene passed. A Chromium run against a mock API verified command palette, optimistic folder creation, three-language control, and WebDAV collection URL proxying (not real API E2E). Six local homepage Lighthouse reports: performance 99–100, accessibility/best practices/SEO 100, CLS 0. Site checks verified 1,579 local destinations and 67 canonical pages.

Synthetic Chromium gallery benchmark (500 fixture photos, mock API): 120 initial tiles, 497.2 ms initial render, 414.7 ms median batch render, 16.7 ms median/18.8 ms p95 animation-frame interval during scripted scroll. This does not measure actual photo uploads or physical devices. The browser rollback test also passed. Build entry point disables Next.js telemetry.

On an earlier PR revision, GitHub Actions completed Website checks, CodeQL, Flutter, repository hygiene, historical volume migration and isolated real Compose installer verification successfully. The integration run passed 16 of 17 tests: a short WebDAV upload exposed a final-part allocation bug. The splitter was corrected and two regression tests passed locally; the corrected run subsequently passed 17/17 real Compose API tests.

The next Compose run passed the isolated installer smoke, all 17 API integration tests and the earlier checks, but the separate persistence/browser suites encountered the shared signup rate limit. CI now restarts the disposable API between independent suites, without changing the production rate limit or clearing storage. The corrected checks still need to finish before merge. Three retention tests passed, including a real Restic preview against a disposable repository. Server and FAQ guide mobile Lighthouse were retested after fixing touch spacing and removing automatic third-party star count fetching; all four categories reached 100, CLS 0. GitHub star links remain intact. Existing website browser tests passed at 360, 768 and 1440 px.

The subsequent CI run passed real persistence, demo and 2FA, and nine Chromium flows, then the existing Sheets language round-trip exposed a regression in the new three-language cycle. Direct English, Hindi and Hinglish controls were restored without replacing the existing test; the command palette still offers a language-switch action. The updated CI run is required before merge.

The direct-language regression fix passed lint, all 35 Node unit tests, a telemetry-disabled production build and the Chromium mock-API test including Hindi reload, direct English return, command-palette switching and direct Hinglish selection. Full Compose browser retest remains required.
