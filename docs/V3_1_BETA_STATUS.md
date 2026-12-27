# 3.1 Smart Family Cloud Beta · engineering checkpoint

Historical #128 checkpoint. See [current status](POLISH_RELEASE_STATUS.md) for the combined candidate.

Target tag: `v3.1.0-beta.1`. The source branch is a candidate, not a released binary set. The published download links still refer to the previous beta. Stable promotion and its existing human gates are not authorized by this checkpoint.

## Feature status

| Area | Implemented in this candidate | Remaining / unverified |
| --- | --- | --- |
| Android automatic backup | Configurable WorkManager charging, Wi-Fi/cellular and bandwidth; recursive selected tree; incremental stamps; generation-safe completion and retry status. | Android SDK/emulator build, real 1,000-file overnight transfer, reboot/Doze, OEM battery behaviour, multiple independent trees and physical trials. |
| Installers | Linux x64 SEA executable, DEB, Portable ZIP and AppImage built and smoke-checked. Existing candidate workflow prepares platform packages. | One-click Windows installer, installed OS tray/autostart and guided upgrade parity; Windows, macOS and iOS builds; signing and physical install tests. |
| Storage/USB/pendrive | Portable storage identity, marker validation, seven-day hash-backed pending transfers, final-chunk/rename recovery, verified dedup, disk-full retry. Selected-file desktop recovery validates bytes and can resume. | Physical drive events, safe eject on three OSs, SMART for all supported devices, full multiple-drive management; physical Restic media testing. |
| Family accounts | Existing full-server accounts, quotas, album access and sessions; improved backup duplicate receipt. | Portable/Docker account parity, Owner/Admin/Member/Guest invitations, device approval and full sharing limits. |
| Remote access | Existing private-network/Tailscale and QR workflows retained. | Secure cross-device approval, Cloudflare tunnel workflow and hotspot/remote tests; do not expose Portable publicly. |
| Vault | Existing streaming and cached decryption recovery; reduced buffer retention; 4 GiB Node stress now within 200 MiB. | Full browser-process RSS, interrupted browser recovery and disk power-cut, isolated database migration on real historical libraries. |
| Photos gallery | Metadata-based collections, archive/unarchive, memories, size/date grouping, batched tiles, smaller progressive previews, search, select/trash/undo. | True server-side pagination/virtualization, drag/pinch selection, locked-folder parity, non-destructive edits, advanced slideshow/accessibility audits. |
| Search and AI | Metadata query filters, typo tolerance, Hindi/Hinglish text; optional consent-based local CLIP rank export/import using actual IDs. | Persistent local vector index, OCR-backed UI, real-weight inference quality, face merge/split, person names and semantic Hindi promises. |
| Cleaner | Exact indexed duplicate review/estimated savings, large videos, old screenshots, manual Trash only. | Similar-image quality, reliable blur and meme/forward classification across all formats; no automatic permanent deletion. |
| Takeout | Multi-ZIP safe offline staging with metadata matching, album paths, dedup, journal resume and error report. | Direct application import and automatic album/date restoration. See [staging guide](TAKEOUT.md). |
| Pocket Server | Existing private-network transfer reused; retry content checks; partial path safeguards and pre-write storage/power checks. | Native foreground 24/7 server, reboot startup, SAF external-drive persistence, large file transfer beyond current limits, multiple family accounts, concurrent long-run hardware tests. |
| Design and languages | Functional Smart Photos controls, English/Hindi/Hinglish status pages, existing branding kept, proposed restore glossary. | Full app-wide redesign, tablet/TV/mobile parity, complete native review of all eight language options. |
| Website | Candidate status with multilingual guides; existing download links, domain/SEO files and branding retained. Three provider badge images made local and three unavailable badge images replaced with linked text. | Publish/deploy new release and verify live download links only after release gates pass; current-build real-data recordings not available. |
| Distribution | Candidate version and artifact inventory advanced; strict checksum validation preserved. | APK/AAB, macOS/Windows/iOS, Docker multiplatform, Pi image, complete SBOM and release assets on GitHub. |

## Verified local evidence

- Root Node unit suite: 32 tests passed. Production TypeScript/Next build and ESLint passed.
- MCP: 4 tests passed; Python AI: 5 tests passed; desktop: 20 passed; candidate/Takeout/OCR fixture/asset and migration-related Python tests: 25 passed.
- Portable: 18 passed; family and mirror fault tests: 15 passed (includes overlapping desktop tests); 1,100 uploads, 1,000 distinct object hashes, 100 duplicates and 11 forced process restarts.
- Restic 0.20.0 (upstream checksum verified): full backup/restore, wrong drive/password and missing original refusal, selected-file restore from a seeded 1 MiB partial on separate Linux tmpfs, and existing mirror faults. No physical drive or power-cut claim.
- Java backup policy simulation: 1,200 synthetic media scan records accepted/rechecked; one mobile Python signing-helper unit test passed. This is not actual Android WorkManager execution.
- 4 GiB Vault Node stress initially exceeded its 200 MiB RSS limit; after buffer fix, same size and threshold passed at 157 MiB peak RSS, with interrupted encryption restart, authentication and byte-hash comparison.
- Smart Photos: production Chromium UI with intercepted 10,000-record synthetic API; 390px and 1280px viewports passed, 72 initial tiles (0.54s and 0.45s first tile). Pure metadata filtering/grouping measured 21.2ms. Not a real backend or actual 10,000-image rendering test.
- Website setup and navigation browser regression: 360px, 768px and 1440px passed after the local badge fix. Local link/canonical checks passed.
- Production npm vulnerability audits: 0 reported in root, Portable, Sheets and MCP; OS/container/mobile vulnerability coverage remains unverified.
- Linux packages: ZIP/DEB generated after native executable health test, AppImage created and smoke-tested. All are local candidate packages, not published release downloads.

## Issue and PR review

- #92: assigned to Sanjhi807; do not duplicate their contribution.
- #96: draft Hinglish glossary completed; native review pending.
- #98: 20 topics in each of three deterministic OCR fixture passes, regression added. No Hindi OCR inference test claimed.
- #103: existing recovery drill credited and incorporated on main; no duplicate merge required. Original PR remains open for normal contributor resolution.
- #89, #90, #88, #91 and related older hardware/account issues: improvements above, not all acceptance criteria fulfilled.
- #111 compatible dependency group incorporated and verified locally. Major Nest upgrades (#112/#113), Flutter plugin breaking updates (#109/#110), Docker major runtime bumps (#117/#118) and GitHub Actions major upgrades (#119/#120/#121) require their own compatibility checks. Draft packaging proposal #27 remains open.
- Follow-ups #129 (direct Takeout library ingestion) and #130 (persistent opt-in semantic index) track remaining work.
- No issues are closed solely because a partial change exists.

## Release blockers

Full Docker/backend integration, Android builds, cross-platform deliverables, physical hardware tests, exact parity, complete model/AI validation and mandatory repository reviews remain outstanding. No stable gates have been altered. Do not publish the new binary set or switch public download URLs unless release checks and required reviews pass.
