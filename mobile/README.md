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

## Connect to a computer

Follow the [desktop server guide](https://itspsr.github.io/bharatbox/server.html). Open the configured HTTPS address in the computer browser and sign in. Select **Security settings → Connect Android phone**. On the phone choose **Scan server QR**, compare the displayed address with the browser and select **Use server**. Enter your own credentials. Scanning does not grant access. If the camera is unavailable, enter the same HTTPS origin manually.

The QR carries only a version prefix and the HTTPS origin. No session, password or token is embedded. Hostnames default to HTTPS. Choose **Where do I get a server?** for setup help.

For a previously generated Android project, make sure the main Android manifest includes the CAMERA permission. Existing runners retain their own manifest. Use a fresh checkout for a clean build.

## Phase 8 · Physical device verification

Use test accounts and disposable copies on two Android devices. Record model family, Android version and build. Check a two-phone transfer against the original SHA-256 after export. Stop midway and retry, then repeat with the receiver backgrounded. Verify an expired QR cannot start another transfer. Run a folder backup with two samples and verify both on the web. [Submit a public report](https://itspsr.github.io/bharatbox/test.html#report) without identifiers or logs.
