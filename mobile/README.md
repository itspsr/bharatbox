# BharatBox mobile

## Pocket Server 3.2 · Android Beta 15

Use two phones on one trusted private IPv4 Wi-Fi network. On the first open Pocket Server → Create Personal Cloud. On the second choose Send files, select a sample up to 512 MiB, scan the first phone’s QR and confirm the destination. Keep the sender open. Enable Background receiver before starting if you need to switch apps on the receiving phone. Check the inbox and export a copy before uninstalling.

The QR carries an ephemeral key. Keep it private. The receiver stops after 30 minutes or backgrounding with the service off. For QR sends, AES-GCM protects the payload in transit. The inbox uses app-private storage. After an interruption, select the original file and scan again. Transfers use 512 KiB chunks with a final SHA-256 check. Partial files older than one hour are cleaned up on opening Pocket. Android 10+ is required for large exports. The optional HTTP dashboard shows progress only and should be enabled only on trusted Wi-Fi. A separate Browser file access switch allows uploads and downloads. Browser file access uses unencrypted HTTP. Anyone with the link on your network can read the entire selected Pocket inbox and upload files. Use trusted Wi-Fi only.

Select Storage Hub → Storage location before starting. Refresh after plugging in removable storage. Android must expose a writable app directory. Verified second copy stores new files on another selected volume, flattened with unique prefixes. Stop and use Android eject. No disk encryption, SMART reporting or always-on service.

Choose Scan QR for automatic backup to scan a readable local folder every 15 seconds while the sender remains open. Scoped storage may prevent access. Duplicate tracking lasts one session. Repeating a session can create additional copies. Test on physical devices before relying on it.


[Android download and walkthrough](https://itspsr.github.io/bharatbox/android.html) · [Server setup](https://itspsr.github.io/bharatbox/server.html)

| Setup | Try demo | Personal server |
|---|---|---|
| Start | Use the practice credentials and code on the phone | Scan the server QR or enter the trusted HTTPS hostname |
| Storage | Temporary app memory, 12 MiB per file and 36 MiB total | Your server, subject to quota and physical capacity |
| Exit | Confirm Exit demo to clear the workspace. Selected originals and saved downloads remain. | Sign out to end the session. Uploaded files stay on the server. |

Demo files never migrate to a personal server. On the Files tab, both upload buttons use the current folder. Adding from Photos saves to the root. When a second factor is required, you have 90 seconds to switch to your authenticator and submit the code. The password remains in memory during this challenge. After the timeout, enter it again.

## Collections

Update the server before connecting. Tap **Photos → Collections** to browse recent photos, favourites, selfies, videos, portraits, duplicates and documents. Open an image from Photos to change labels. Use **Index photos** under Duplicates for server-side matching. Demo labels last only until exit.

## Photo viewer

Tap an image in Files or Photos and pinch to zoom. The download button saves the original. On a personal server, **Create link** allows anyone with the link to download the original for 24 hours, including embedded location data. Copy or revoke before closing the viewer. Manage existing links from web Drive. Demo mode has no sharing.

## Build from source

Use Flutter 3.50.3, Python 3, the Android SDK and Java 17. For iOS use macOS with Xcode and set your development team in the generated Runner project. From this directory run

```sh
python3 prepare.py
flutter pub get
flutter analyze
flutter test
flutter run
```

The preparation script generates runners and registers the Android Downloads channel. Use a fresh checkout for customized runners. Set your server's PUBLIC_ORIGIN to its HTTPS origin. Enroll a fingerprint or face on the device. Update the server before connecting [Android Beta 15](https://github.com/itspsr/bharatbox/releases/tag/android-v0.1.0-beta.15). Enter its trusted HTTPS origin and choose **Next**. After the health and origin check, enter email, then password. Choose **Verify and sign in** and confirm with biometrics. Enter TOTP or a recovery code only when prompted. Choose **Upload files** or **Add photos**. Keep the app open until it confirms completion. Files go to the current folder. Uploads from Photos go to the root. Tap a file to stream a copy to Downloads on Android 10+. The fallback on other platforms supports 32 MiB. Use web Drive for larger downloads there. Resolve filename collisions and incomplete uploads in Drive.

**Media backup** on Android schedules one selected local folder on unmetered networks when battery permits. Choose a Camera or WhatsApp folder for direct files. For Google Takeout, extract first and select Google Photos for a recursive media-only import. No ZIP extraction, JSON metadata or album reconstruction. Uploads use a filename suffix and go to Drive root. WorkManager checks about every 30 minutes, up to 20 successes per batch. Timing depends on Android. Check progress in Media backup.

The job uses an Android Keystore encrypted session while the UI is locked. Stopping, signing out, signing in again or expiry clears the job. Selecting again can cause name conflicts. If sign-out fails, revoke the session in web settings. Keep the app open for manual uploads. Video previews use temporary storage up to 256 MiB. Test with copies before relying on backup.

## Connect to a computer

Follow the [desktop server guide](https://itspsr.github.io/bharatbox/server.html). Open the configured HTTPS address in the computer browser and sign in. Select **Security settings → Connect Android phone**. On the phone choose **Scan server QR**, compare the displayed address with the browser and select **Use server**. Enter your own credentials. Scanning does not grant access. If the camera is unavailable, enter the same HTTPS origin manually.

The QR carries only a version prefix and the HTTPS origin. No session, password or token is embedded. Hostnames default to HTTPS. Choose **Where do I get a server?** for setup help.

For a previously generated Android project, make sure the main Android manifest includes the CAMERA permission. Existing runners retain their own manifest. Use a fresh checkout for a clean build.

## Phase 8 · Physical device verification

Use test accounts and disposable copies on two Android devices. Record model family, Android version and build. Check a two-phone transfer against the original SHA-256 after export. Stop midway and retry, then repeat with the receiver backgrounded. Verify an expired QR cannot start another transfer. Run a folder backup with two samples and verify both on the web. [Submit a public report](https://itspsr.github.io/bharatbox/test.html#report) without identifiers or logs.

## Local release signing

In a fresh checkout use Python 3.11+, the CI Flutter version, JDK 17, Android Build Tools and an existing owner-controlled release keystore outside the checkout. Confirm the expected public SHA-256 certificate fingerprint independently. Keep the same key for updates and maintain an offline backup. Never post keys or passwords.

From mobile, run `python sign_candidate.py /path/to/owner.keystore ALIAS CERTIFICATE_SHA256`. Enter passwords in the terminal prompts. This temporarily sets release signing in the generated Android project, runs the release build and restores the Gradle file. Only use the output under build/candidate after verification. The script checks the signature and fingerprint and creates SHA256SUMS. It does not publish.

Verify two consecutive builds with increasing version codes on a test phone. Install the first, save test data, then update in place. Verify the second retained the data. Export files before switching from a debug certificate. A debug build may require uninstalling.
