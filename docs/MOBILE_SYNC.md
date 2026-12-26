# Mobile photo auto-upload (WebDAV Beta)

The full workspace has a dedicated **Photos auto-upload** folder with a separate, revocable app password. The endpoint is not a general-purpose WebDAV filesystem. Use a trusted HTTPS URL on phones.

1. In BharatBox open Settings and create a WebDAV app password. Save it privately; it is shown once and expires after 90 days.
2. In FolderSync on Android or PhotoSync on iOS, add a WebDAV destination with the URL and username shown in BharatBox. Use the app password, not your BharatBox login password.
3. Choose one test camera folder, upload-only direction (no two-way deletion), and optionally Wi-Fi only. Upload a disposable photo manually before scheduling more.
4. Confirm that the file is in the Photos auto-upload folder and opens. Set background permissions and schedules according to the phone OS and app. Rotate the credential before expiry or revoke it when the phone is lost.

Supported operations include listing, upload with known length, downloading and Trash. Move/copy, locking, arbitrary folders and uploads without a known length are not supported. Actual FolderSync and PhotoSync phone workflows are Untested; app availability or pricing is independent of BharatBox. No fabricated screenshots are included.

**हिन्दी:** पहले एक फ़ोटो भेजकर जाँचें; फिर सिर्फ़ अपलोड वाला सिंक चुनें।
**Hinglish:** App password private rakho, pehle ek test photo bhejo.
