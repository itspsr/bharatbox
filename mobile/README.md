# BharatBox mobile

## Pocket Server 3.2 · Android Beta 15

Use two phones on one trusted private IPv4 Wi-Fi network. On the first open Pocket Server → Create Personal Cloud. On the second choose Send files, select a sample smaller than 4 GiB (use a small photo first), scan the first phone’s QR and confirm the destination. Keep the sender open. Enable Background receiver before starting if you need to switch apps on the receiving phone. Check the inbox and export a copy before uninstalling.

The QR carries an ephemeral key. Keep it private. The receiver stops after 30 minutes by default or when backgrounded with the service off. For longer QR sessions, turn on **Two-hour QR session** on both phones before starting. Browser access remains limited to 30 minutes and 512 MiB per upload. Android can end the foreground receiver earlier. Closing the task, rebooting or losing power requires a new QR. Continuous 24/7 and real screen-off operation are untested. The sending phone needs temporary space for the largest selected file. For QR sends, AES-GCM protects the payload in transit. The inbox uses app-private storage. After an interruption, select the original file and scan again. Transfers use 512 KiB chunks with a final SHA-256 check. Pocket retains interrupted QR files for seven days and discards incomplete trailing chunks on retry. Temporary browser copies expire after one hour. Cleanup runs when the inbox opens. Android 10+ is required for large exports. The optional HTTP dashboard shows progress only and should be enabled only on trusted Wi-Fi. A separate Browser file access switch allows uploads and downloads. Browser file access uses unencrypted HTTP. Anyone with the link on your network can read the entire selected Pocket inbox and upload files. Use trusted Wi-Fi only.

Select Storage Hub → Storage location before starting. Refresh after plugging in removable storage. Android must expose a writable app directory. Verified second copy stores new files on another selected volume, flattened with unique prefixes. Stop and use Android eject. No disk encryption, SMART reporting or always-on service. Phone storage requires confirmation when automatically selected. The receiver checks battery, reported temperature, connection and selected-drive free space and pauses rather than silently redirecting to another drive. It stops on detected low battery (below 15%), severe thermal status or reported battery temperature of 45°C or higher; hardware reports may be unavailable. These limits are software precautions, not validation for 24/7 use.

Choose Scan QR for automatic backup to scan a readable local folder every 15 seconds while the sender remains open. Scoped storage may prevent access. New QR inbox files use a content-addressed name internally: the same filename and SHA-256 bytes are verified and acknowledged without creating a second copy. Older inbox files keep their original names and may still create duplicates. Different names remain distinct. If a committed file fails verification, inspect it before retrying; the receiver will not overwrite it. Test on physical devices before relying on it.

[Android download and walkthrough](https://itspsr.github.io/bharatbox/android.html) · [Server setup](https://itspsr.github.io/bharatbox/server.html)

| Setup | Try demo | Personal server |
|---|---|---|
| Start | Use the practice credentials and code on the phone | Scan the server QR or enter the trusted HTTPS hostname |
| Storage | Temporary app memory, 12 MiB per file and 36 MiB total | Your server, subject to quota and physical capacity |
| Exit | Confirm Exit demo to clear the workspace. Selected originals and saved downloads remain. | Sign out to end the session. Uploaded files stay on the server. |

Demo files never migrate to a personal server. On the Files tab, both upload buttons use the current folder. Adding from Photos saves to the root. When a second factor is required, you have 90 seconds to switch to your authenticator and submit the code. The password remains in memory during this challenge. After the timeout, enter it again.

## Scheduled Android backups to your HTTPS server

From the personal workspace open **Media backup → Automatic folder backup**. Choose
whether to require unmetered Wi-Fi and charging, and set the transfer speed limit.
Disabling Wi-Fi-only backup permits mobile data and associated charges. Android
still applies its own battery, network and idle restrictions.

Choose **Automatic folder backup** and pick a local folder such as Camera.
To include Screenshots, WhatsApp media or another folder, reopen **Media backup**
in the same session and tap **Add another folder** for each additional location.
The next scan includes all selected trees with the original network, charging
and speed preferences. Adding a folder preserves earlier saves and partial uploads.
An unavailable drive can be reconnected for a later scan. Hidden directories and
non-media files are skipped. **Replace all backup folders** starts a fresh watch.
A one-time import also replaces the active job. **Stop backup** releases all
selected folder permissions. No original is removed. The server may deduplicate identical completed
backups; the worker verifies existing uploaded chunk digests when resuming. It
reports the saved count, last successful save, current file progress, resumable
upload count and server errors. The count of open uploads is not a count of every
unsynced file in the selected trees.

The WorkManager job is persisted and eligible for rescheduling after a normal
Android reboot. Timing is controlled by Android; it is not guaranteed during
Doze, a force stop or vendor battery restrictions. Physical overnight, reboot,
1,000-file end-to-end, USB disconnect and long-running Pocket tests remain
unverified. The host-side BackupPolicy test checks constraints and incremental
stamp rules for 1,200 synthetic records, not real Android uploads.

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
