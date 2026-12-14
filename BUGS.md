# Bug log

## Open

| Area | Issue | State |
| --- | --- | --- |
| Upload cleanup | Interrupted uploads reserve quota until explicitly cancelled. Automatic expiry and reconciliation are part of P2. | Open |
| Storage verification | The first S3 emulator rejected multipart abort. A second emulator passed the flow. The real MinIO API integration passed in run 48625067974. | Fixed |

| Upload request parsing | Chunk buffering can begin before the API checks the session and upload owner. Authenticate before buffering and bound concurrent chunk reads in P2. | Open |
| Multipart reconciliation | A storage operation may succeed before its database transaction commits. P2 needs reliable reconciliation of abandoned multipart uploads and unattached objects. | Open |
| Auth rate limits | Counters are per API process and forwarded client addresses are intentionally untrusted. A shared proxy uses one peer budget, and restarts reset counters. Use a shared store and a verified ingress policy in P6. | Open |
| Object storage credentials | The API currently uses the same MinIO identity as the storage bootstrap. Provision a bucket-scoped runtime identity for P6. | Open |

## Fixed and verified

| Area | Issue | Verification |
| --- | --- | --- |
| Unit runner | The TSX CLI tried to open a local socket unavailable in the workspace. | Node's test runner with the TSX import hook ran all three unit tests. |
| Next.js build | The root package declared CommonJS, which conflicted with Next.js source modules. | The production build passed after removing the declaration. |

## CI history

- [Initial GitHub Actions run](https://github.com/itspsr/bharatbox/actions/runs/48621339812) passed the unit tests, then failed during Compose startup because Quay returned HTTP 401 for the legacy MinIO image. This prevented API and browser suites from running on that job.

- QA found that sign-out after signup left the screen in signup mode. The UI now returns to Sign in and clears the second-factor challenge. The integrated Chromium suite passed after the fix.

- [P1 verification run 48623179764](https://github.com/itspsr/bharatbox/actions/runs/48623179764) started Compose successfully and passed all four API scenarios. Playwright's system dependency installation failed on the runner because its Ubuntu repositories lacked the requested font packages. This prevented that job from reaching browser and persistence verification.

- [P1 verification run 48624105549](https://github.com/itspsr/bharatbox/actions/runs/48624105549) passed the build, lint, unit tests, fresh Compose startup, and 4 API scenarios. All recreated containers became healthy. The persistence test then lost its pre-restart HTTP socket. Sending requests on fresh connections fixed the issue in run 48625067974.

- Notes reload and reminder repeat controls used implicit labels that included field contents in Chromium. Added stable accessible names. The notes reconnect test passed on run 48991458853. Repeat passed in run 48992564088.

- Flutter analysis in run 48992150793 reported two deprecated Material imports. Migrated the app and test to material_ui using the pinned SDK template. Analysis, tests and Android debug build passed in run 48992564114.

- The reminder occurrence API delivered a due item while Chromium still showed an empty inbox on run 48991961542. Refresh now listens for visibility changes and polls briefly around due times. Chromium passed in run 48992564088.

- Beta 2 sign-in layout initially failed the small-screen widget test. A scrollable column keeps the full form mounted. The corrected build passed all five Flutter tests.

- Fixed Android Beta 4 file_picker JVM mismatch by targeting JVM 11 for Kotlin alongside Java 11. The rebuilt APK passed verification after a transient Gradle dependency fetch retry.

- Beta 5 login tests initially kept the app detached and triggered the lock. Tests now enter the foreground explicitly and check authenticated account loading. Both login paths passed.

- Beta 7 fixes losing the password step when switching to an authenticator. A signed-in demo now asks before exiting through Back or logout. Demo gallery selection opens Photos after upload. The setup guide distinguishes the current folder from the Drive root.
