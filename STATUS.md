# Project status

## Done

- Published the initial source checkpoint on GitHub.
- Tested signup and login, revocable sessions, private folders, quota checks, and authenticated downloads.
- Tested multipart upload completion, cancellation, and resume against PostgreSQL 17 and an S3 emulator. Chromium covered signup, folders, file transfer, reload, and sign-out at desktop and mobile widths.

## Latest P1 verification

- Local production build and lint passed.
- Unit tests: 7 passed.
- PostgreSQL 17 and S3 emulator API tests: 4 passed.
- Chromium: 4 scenarios passed, including Drive at 390px and 1280px, TOTP and session management, and the PWA offline fallback.
- Real Compose: verification pending on the GitHub Actions runner.

## In progress

P1 Foundation and auth. Work includes first-run Compose setup, 2FA and recovery, session management, PWA installation, and build, lint, and test gates.

## Exact next step

Coordinate the auth API contract, run the production build and lint, then run the PostgreSQL and browser suites alongside the Compose smoke test. Record the outcomes here before declaring P1 complete and beginning P2.

## Remaining phases

| Phase | Scope | Status |
| --- | --- | --- |
| P1 | Foundation and auth | In progress |
| P2 | Drive | Partial from the initial checkpoint |
| P3 | Notes and Reminders | Not done |
| P4 | Sheets | Not done |
| P5 | Photos and mobile | Not done |
| P6 | AI and security | Not done |
| P7 | Release, public project media, and discoverability | Not done |
