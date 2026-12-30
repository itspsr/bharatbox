# v3.1.0-beta.1 (unreleased polish candidate)

- Photos now opens in batches of up to 20,000 uploads with a full-library option for cross-batch search. Added Hindi and Hinglish prompts for photo recovery and workbook revisions. Added Chromium coverage for conflicting workbook edits and Vault recovery.

- Added server-side Drive copies, persistent stars, guarded Undo and optimistic share actions; expanded common workspace and workbook translations, Windows installer guards, notify-only update checks, weekly integrity checks and optional exact-case WebDAV lookup. Added isolated full-workspace online import with checksum verification and expanded Chromium acceptance. 46e174a5 passed Windows/Linux installer, rollback, resumable HTTP and 17 Docker API tests plus Chromium Drive/Notes/Reminders/Sheets operations. Actual ad22a589 MinIO fresh Compose recovery verified 128 original objects, login and multipart download. Follow-up adds 339 localized entries including spreadsheet ribbon/menu controls, memoized gallery rows and independent CI failure reporting. Local build, lint and 73 Node tests passed; full current-head browser CI pending. Synthetic gallery meets DOM/RSS limits but still misses strict frame-p95.

- Added revision-guarded Undo for Notes, Reminders and workbook metadata, progressive initial gallery results, configurable health thresholds and optional database integrity reports. Expanded real host-bridge backup/recovery and update rollback CI fixtures and representative WebDAV requests; fresh CI confirmation pending. The preceding checkpoint passed all seven workflows.

- Added scoped WebDAV custom properties and bounded recursive collection copies (real rclone and litmus Class 1 passed on the preceding head); optimized gallery scrolling. Added opt-in host-connected administrator actions for backup, checks, selective recovery, alert testing and prepared updates. Fresh integration verification is pending.
- Added background video previews, a windowed gallery with default timeline scroll restoration, CSV/JSON activity export, optimistic favourite and album edits, and an experimental online Restic export. Real disposable CI passed a worker-kill recovery and 2 GiB HTTP restart drill. Added opt-in separate-project snapshot rollback; the healthy and broken-image rollback drill passed on the preceding candidate. See the status table for recovery and performance limits.
- Added bounded chunked WebDAV uploads, export-confirmed archive pruning, accessible keyboard selection and a host-side daily backup scheduler with weekly checks. Expanded Docker, Windows installer and Chromium fixtures are pending current-candidate CI.
- Added local-draft-preserving Notes rejection rollback, Drive move/restore optimistic changes and optional scheduled host alerts with cooldown and retry. Live provider delivery and the expanded browser acceptance matrix remain unverified.
- Added browser installation controls, bounded authenticated share-target handling, offline shell and update prompt.
- Added command palette, owner-scoped search, loading states and rollback on failed folder creation.
- Added durable upload completion receipts, persistent thumbnail jobs and progressive WebP previews.
- Added scoped WebDAV app passwords, session/device controls and admin health summaries.
- Added guided local installation, HTTPS and private-access guides, optional share-only tunnel, drive reports and backup/update wrappers.
- Added automated tests and synthetic benchmarks. Native OS integrations, live deployment, physical recovery and third-party phone apps remain Untested. See [polish status](docs/POLISH_RELEASE_STATUS.md).

- Android: configurable WorkManager network, charging and speed policies; recursive scan and durable completion tracking. Pocket retry integrity and storage/power safeguards.
- Full server: duplicate backup completion receipts and storage existence checks; additive photo archive and metadata collections.
- Smart Photos: date/text search, memories, progressive thumbnails, batched gallery, archive/undo, duplicate review and optional local AI ranking import.
- Portable: checked resumable uploads, verified deduplication, storage identity and recovery after interrupted writes.
- Desktop: selected-file recovery validates partial and final bytes before publication.
- Vault: consumed buffer release and bounded streaming; legacy envelope support retained.
- Takeout: staged photo import into private albums with retry support.
- Updated compatible npm dependencies, localized candidate status pages and local directory badges.

See the [candidate verification tracker](docs/V3_1_BETA_STATUS.md). This is not a published release.

## v3.0.0-beta.1 · Development Preview

[Preview scope and known limitations](marketing/BETA.md). New install, USB and remote access guides are available in English, Hindi and Hinglish. Portable starts manually on a USB drive.

## BharatBox 3.0 development preview

Portable metadata upgrades now save a database copy first. Android folder backups use timed batches. The new homepages offer English, Hindi and Hinglish. Keep a separate backup while testing.

हिंदी में भी मुखपृष्ठ पढ़ें। पोर्टेबल संस्करण बदलाव से पहले डेटाबेस की प्रति बनाता है। जाँच के लिए अलग कॉपी रखें।

Ab homepage Hinglish mein bhi padhein. Portable upgrade se pehle database ki copy banti hai. Test ke liye alag backup rakhein.

## BharatBox v2.3.0 Family Cloud Reliability

Reliability Beta · Pehle ek sample photo bhejo aur restore karke dekho. Original files ki alag copy rakho.

- Drive adds common trash and restore checks. Portable and Docker accounts and storage remain separate.
- Android scheduled folders on the full server add retry backoff, transfer pacing and progress notifications where enabled. Test overnight backup before relying on it. Portable Photo Drop still runs in the foreground.
- Large Vault encryption can reuse completed chunks in the same browser. Select the same original and credentials. Decryption starts over. Use 2.3 or later to open new large files. Allow at least twice the input size in temporary space.
- Live Sheets adds named checkpoints, change history and owner restore. Phone Drop can select a private network address.
- The separate desktop companion can preview a prepared backup and export selected files. A full temporary restore needs free space. USB events, hotspot and Pi desktop setup need physical testing.
- Android packages marked debug are for testing. The iOS developer archive cannot be installed directly. Treat the Mac build as unnotarized unless separately confirmed. Use SHA256SUMS for downloads.

[Previous release](https://github.com/itspsr/bharatbox/releases/tag/v2.2.0)
