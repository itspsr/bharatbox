# Project decisions

| Decision | Reason |
| --- | --- |
| AGPL-3.0-only license | Keeps the source available to users of modified network deployments under the license terms. |
| Same-origin Next.js proxy to NestJS | The browser uses HTTP-only session cookies and the API stays on the private application network. |
| PostgreSQL for metadata, S3 for file bytes | Database constraints enforce ownership and quota accounting. The storage endpoint can be configured independently. |
| Use an S3 emulator for local integration when MinIO is unavailable | Exercises multipart and authorization flows. The production Compose gate still requires real MinIO. |
| First-run deployment binds to loopback | Local deployment can be tested before a production HTTPS configuration is ready. |
| Use Univer's Apache-2.0 core for Sheets | The free core supplies spreadsheet editing and formulas. Charts and built-in XLSX exchange have commercial licensing restrictions. Evaluate separate open-source chart and file conversion options in P4 and verify their licenses before use. |
| Keep local AI opt-in and disabled by default | Installation and standard workspace use remain independent of model downloads and inference. |

Univer licensing references: [Open-source and commercial editions](https://univer.ai/about/) and [import/export integration](https://docs.univer.ai/guides/sheets/features/import-export).

## Foundation security

- Authenticate users with versioned scrypt hashes. Upgrade a legacy hash on successful sign-in.
- Encrypt TOTP seeds with an instance-owned AES-256-GCM key. Consume recovery codes and OTP counters transactionally to prevent replay.
- Grant admin status through a command available to the host operator. Public signup always creates an ordinary account.
- Cache a public offline screen in the PWA service worker. Account responses and files stay out of its cache.
- Build the MinIO Community Edition image from a pinned upstream source revision. The legacy public image returned HTTP 401 on GitHub Actions.

## Drive phase design

- Treat a file or folder as a stable item, with immutable file versions. Usage includes retained versions and trashed files until permanent cleanup succeeds.
- Validate moves and restores under a per-owner transaction. Reject destination cycles and conflicting live names. Hide descendants of a trashed folder from normal browsing and share access.
- Store public share tokens as hashes and issue short-lived access after password verification. Recheck revocation and expiry when serving shared content.
- Record upload expiry and storage cleanup in PostgreSQL. Redis and BullMQ run retryable jobs without deciding the authoritative quota state.
- Schedule cleanup with a single BullMQ worker. Let a bounded database scan recover overdue uploads after a worker or Redis restart. Delete a quota reservation only after object storage confirms cleanup.
- Exchange a share token from the public page URL fragment for a short-lived, path-scoped cookie grant. Persist only token hashes and recheck expiry, revocation, and effective visibility before download.
- Limit previews to bounded plain text and verified raster types. Keep other formats available as attachments.

## Notes and Reminders

Notes use structured paragraph and checklist blocks. IndexedDB stores account-scoped offline changes. A revision check prevents a stale edit from silently replacing a newer one. Choosing a local edit after a server deletion creates a new ID. Offline editing starts from an already opened workspace.

The reminder worker stores inbox occurrences before attempting optional browser delivery. Daily and weekly reminders advance at fixed 24-hour and 168-hour intervals. The worker records the earliest missed occurrence after downtime and advances to the next future slot.

Sheets uses the Apache-2.0 Univer core preset with a separate browser bundle. ExcelJS handles basic XLSX interchange, Papa Parse handles CSV, and Chart.js renders temporary bar charts. No commercial Univer plugin or remote conversion service is required.

- Mobile pairing shares only a versioned HTTPS origin. Users confirm the address and authenticate separately. The server stays on the computer. Tailscale Serve is an optional private HTTPS proxy.

- Android uses the same Drive UI for a bounded in-memory demo and authenticated servers. The separate Docker demo defaults to loopback and supports a private HTTPS origin. Keep credentials unique per demo. Android saves downloads up to 32 MiB because the picker receives bytes in memory.

- Server operators configure DEFAULT_QUOTA_GIB for new accounts. Existing quotas remain unchanged. Android 10+ uses pending MediaStore Downloads entries and publishes after byte-count verification. Other platforms retain the 32 MiB picker fallback.

- Keep the pending second-factor password in app memory for a 90-second challenge so users can switch to an authenticator. Clear the code on background, invalidate expired challenges and retain the existing lock on authenticated server sessions.
