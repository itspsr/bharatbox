# Family services · proposals only

The full server retains PostgreSQL, Redis and S3-compatible storage. Portable runs SQLite WAL separately. Do not mount a production database into Portable. Keep AGPL core features available offline without payment.

## Optional services

| Draft offer | Hypothesis, not a charge | Boundary |
| --- | --- | --- |
| Encrypted relay | ₹99 per household/month | Outbound-only connector, device approval, end-to-end tunnel, rotating access and explicit revocation |
| Emergency backup | ₹199/month for 100 GB | Client encryption, offline recovery secret, encrypted manifests and version retention |
| Studio support | ₹999/month for a small office | Scheduled installation help, no default access or telemetry |

Validate costs, cancellation and applicable requirements before offering UPI Autopay. Keep payments separate from keys and file indices. The site links only to a voluntary public interest request. No payments or hidden signups.

A peer backup would exchange device public keys in person and verify a short code. Use an established encrypted transport and repository format. Expose append-only opaque snapshots to the peer with a storage cap. Verify a restore locally before trusting it. A malicious peer can withhold data. Keep offline copies. The relay can see timing and traffic size. Never send it plaintext, recovery secrets or document names.

## Collaboration, updates and extensions

Sheets prototype target: authorize membership per workbook before opening a WebSocket, bind room IDs server-side, use one Yjs map per sheet with stable row IDs, persist updates and periodic snapshots, expire presence and disconnect on logout. Test concurrent edits, deleted rows and offline replay. Current Sheets remains single-editor.

Update design: verify signed manifests and architecture, reject downgrades, stop writes, check free space, take a verified snapshot, stage the new binary alongside the current version, switch on successful health check and revert with a matched data snapshot on failure. No automatic update execution today.

Plugin design: signed manifests request specific read, write or network capabilities. Run isolated workers with per-account, expiring grants. Reject broad filesystem paths, Vault keys and cross-account lookups. Expose an audit record and a revoke button. No third-party code loading yet.
