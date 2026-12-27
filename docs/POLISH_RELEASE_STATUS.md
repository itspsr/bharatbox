# Polish source candidate: verification status

The branch prepares a minor-version candidate, not a new published download. Keep an independent backup. The following is a progress record, not an assertion that the whole checklist is complete.

| Item | Status | Evidence and remaining scope |
| --- | --- | --- |
| A1 PWA | Partial | Manifest, maskable icon, offline shell, install/update controls, authenticated bounded share target. Native Android share and iOS installation Untested. |
| A2 Optimistic UI | Partial | Loading skeletons, error boundaries and rollback for folder edits, Sheets metadata and Reminders. Cross-app Undo and offline retry coverage pending. |
| A3 Command palette | Partial | Real owner-scoped search, navigation, shortcut help and actions; full accessibility/device regression pending. |
| A4 Localization | Partial | New palette/loading strings have EN/HI/Hinglish key parity; broader copy and native review pending. |
| A5 Media queue | Partial | Persistent leased jobs, retries, backfill/pause and WebP processing; FFmpeg poster and preview jobs with cancellation. Interrupted jobs restart from source. See item 1. |
| A6 Progressive gallery | Partial | Two WebP sizes, real BlurHash placeholders and a windowed grid. Metadata still accumulates. See item 2. |
| A7 Resumable upload | Partial | Existing chunk protocol and new durable completion receipts; synthetic 2 GiB simulation passed, real restart/network transfer pending. |
| A8 WebDAV | Partial | Dedicated scoped upload folder, expiring app passwords, listing, PUT/GET/HEAD, single range, Trash. File MOVE and COPY, ETags. No locks or full property support. Third-party apps Untested. |
| A9 Installer | Partial | POSIX guided local/Caddy/Tailscale modes, dry run and safe stop; basic PowerShell setup. Actual Docker/Windows tests, QR and Windows storage selection pending. |
| A10 Health | Partial | Admin-only health summaries, optional drive and backup reports; no actual host SMART or alert delivery, full database integrity check pending. |
| A11 Sessions | Partial | Coarse device label, last seen, revoke others and activity export. Authenticated Vault-envelope download requests logged without filenames or contents; local decryption cannot be observed. Opt-in archive and retention. Physical size limits and CSV pending. |
| A12 E2E | Partial | New integration/browser fixtures added to CI; full end-to-end migration and real Docker checks pending. |
| B1 HTTPS | Untested | Caddy overlay and setup guide; certificate issuance needs a real domain. |
| B2 Tailscale | Untested | Host-client workflow documented; account and network test required. |
| B3 Tunnel | Untested | Share-only proxy and optional tunnel overlay; real account/domain/rate rules pending. |
| B4 Storage | Untested | Opt-in fresh-project binding and installer prompts; real SSD/HDD validation pending. |
| B5 Power | Partial | Power recovery guidance, existing restart behavior; real UPS/power-cut test pending. |
| B6 SMART | Partial | Mock smartctl parsing/threshold and sanitized report; real USB bridge and alert delivery pending. |
| B7 Restic | Partial | Portable verified mirror wrapper and cold workspace snapshot; explicit retention preview/apply tested with a disposable Restic repository; online logical export added. See item 6. |
| B8 Update | Partial | Dry-run and explicit compatible rollback script; no automatic database rollback; real Compose test pending. |
| C1 Guides | Complete | All requested guide topics included in English, selected Hindi/Hinglish summaries; no real hardware screenshots supplied. |
| C2 README | Complete | Three READMEs and changelog updated; public downloads unchanged. |
| C3 Website | Partial | Existing server, FAQ and localized guides updated; live deployment requires merge. |
## Additional acceptance criteria

| Item | Status | Evidence and open work |
| --- | --- | --- |
| 1 Video | Partial | Three local tests including corrupt input and cancellation. Synthetic 1080p clip, 1,003,179 bytes to 19,291 bytes in 531 ms on one run. Forced process death and full recovery drill pending. |
| 2 Gallery | Partial | Synthetic browser scroll with 4× CPU throttling, 50 mounted tiles peak. 5k and 20k p95 frame intervals 59.1 and 66.3 ms, browser RSS 473.7 and 493.1 MiB. Misses 60 fps. |
| 3 Optimistic changes | Partial | Browser fixtures for Sheets and Reminders. Full Photos, Notes and Drive failure matrix pending. |
| 4 WebDAV | Partial | Seven local tests. Real rclone CI added. Full litmus suite and client compatibility outstanding. |
| 5 Alerts and retention | Partial | Admin banners, hourly archive batches and JSON export. External delivery retries, cooldown and CSV pending. |
| 6 Workspace recovery | Partial | Two local tests using synthetic data and real Restic, including corruption rejection. Disposable MinIO and fresh database check added to CI. Scheduling UI, selective import and real providers outstanding. |
| 7 Update rollback | Partial | Eleven installer and controller checks using simulated commands. Cached image rollback cannot reverse a schema change. Real Docker rollback and data comparison pending. |
| 8 Acceptance | Partial | Browser flows and artifact collection in CI. Full interruption, collaboration, PWA and recovery coverage still pending. |

Local checks on the combined source included a production build, lint, 49 Node tests, ShellCheck and four production npm audits with no findings. The 2 GiB upload simulation resumed after 230 of 256 chunks. A real restart during HTTP transfer still needs verification. Check the current commit's Actions results separately.

## Review and recovery

Draft. Merge 2c683da includes #128 through 6df9148. The 22 shared paths included CI, server storage, Photos routes, schema, UI, dependencies and documentation. Fifteen conflicts were reconciled on the polish branch. Review this combined change and consider #128 superseded after confirming coverage. No release requested.

Before upgrading, keep an independent backup of database and file storage and rehearse recovery in a fresh project. Preserve existing volumes. The online export is supplemental. Avoid switching back to an older image against an incompatible database.

After merge, check the Pages deployment, request the root, /hi/ and /hinglish/ on bharatbox.cloud, verify language, canonical and alternate links, open each rendered README on GitHub and compare linked downloads against release checksums.
