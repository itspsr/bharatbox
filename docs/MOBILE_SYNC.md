# Mobile photo auto-upload (WebDAV Beta)

The full workspace has a dedicated **Photos auto-upload** folder with a separate, revocable app password. The endpoint is not a general-purpose WebDAV filesystem. Use a trusted HTTPS URL on phones.

1. In BharatBox open Settings and create a WebDAV app password. Save it privately; it is shown once and expires after 90 days.
2. In FolderSync on Android or PhotoSync on iOS, add a WebDAV destination with the URL and username shown in BharatBox. Use the app password, not your BharatBox login password.
3. Choose one test camera folder, upload-only direction (no two-way deletion), and optionally Wi-Fi only. Upload a disposable photo manually before scheduling more.
4. Confirm that the file is in the Photos auto-upload folder and opens. Set background permissions and schedules according to the phone OS and app. Rotate the credential before expiry or revoke it when the phone is lost.

## Compatibility in the candidate

| Operation | Scope |
| --- | --- |
| OPTIONS, PROPFIND | Current item or its immediate children (Depth 0 or 1). Up to 5,000 entries per listing. |
| MKCOL, DELETE | Create a subfolder or move an item to Trash. The upload root is protected. |
| PUT | Known length, streamed in bounded parts; unknown-length HTTP chunked transfers use a single bounded temporary upload (up to 512 MiB, subject to quota and temporary disk space). Larger files should use a known length. For overwrite protection use If-Match with the current ETag or If-None-Match with an asterisk when creating. |
| GET, HEAD | Whole file or a single byte range. |
| COPY | Files and nested collections within the same upload folder tree. Collection copies are bounded to 256 objects and 512 MiB; Depth 0 creates an empty collection. |
| MOVE | Files and folders inside the same tree. Replaced items go to Trash; moving a collection into itself is refused. |
| PROPPATCH | Atomic custom-property updates and modification timestamps; locks are unsupported. |

Names preserve their spelling with Unicode normalization. Existing credentials use case-insensitive lookup. New credentials can opt into exact-case matching; mismatched paths do not resolve or overwrite an existing file. To preserve compatibility with Drive and Windows, two sibling names differing only in case are still disallowed. Use distinct names for distinct photos. Replacing a file also consumes space for its previous version. If an app reports a conflict, refresh and compare the files before trying again.

| Client / suite | Verification |
| --- | --- |
| rclone | Tested: actual CI client round trip with a Unicode filename, move, download and delete. |
| Scoped HTTP API fixtures | Tested: listing, byte ranges, conditional overwrite, file copy/move, timestamp and deletion. |
| litmus | Tested: basic, copymove, props and http Class 1 suites passed disposable CI at 149b6060. Class 2 locks and unlimited collection copies are outside this scope. |
| FolderSync | Untested (needs real Android hardware). |
| PhotoSync | Untested (needs real phone hardware). |
| Cyberduck | Untested (needs actual client). |
| macOS Finder | Untested (needs actual client). |
| Windows Explorer | Untested (needs actual client). |

CI passed representative HTTP request patterns for all five named client families; these are not actual client runs.

App availability and pricing are independent of BharatBox. Full WebDAV
interoperability remains unverified.

**हिन्दी:** पहले एक फ़ोटो भेजकर जाँचें; फिर सिर्फ़ अपलोड वाला सिंक चुनें।
**Hinglish:** App password private rakho, pehle ek test photo bhejo.
