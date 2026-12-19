# Security

This development checkpoint is intended for loopback access. Report security issues privately to the repository maintainer. Include affected versions or commits and enough detail to reproduce the issue with dummy data. Keep passwords, tokens, private URLs, and user files out of reports.

## Threat model · 2.0 preview

Protect originals, account sessions, encryption keys and family metadata. A stolen unencrypted disk, compromised browser or malicious administrator can expose ordinary files. Use device encryption, private networking, unique accounts, MFA and independent restore drills. Vault requires a trusted client and recovery key. Server compromise can replace the web client.

Portable starts on loopback. Enabling the QR opens one private address for guest uploads for ten minutes. Anyone observing that network can read or inject traffic, fill storage or submit malicious files. Never expose the inbox to the internet. Avoid shared networks, close sharing after use and inspect only trusted files. The OCR index, names and images are unencrypted. Only process trusted sample images with updated local tools. Crash leftovers ending in .part may contain private bytes. Keep the whole directory private.

Debug signing, ad-hoc Mac signing and checksums do not establish audited provenance. Independent security audit planned. Report issues privately using GitHub private reporting when enabled. Keep exploit details and personal data out of public issues.
