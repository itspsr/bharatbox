# BharatBox mobile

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

The preparation script generates runners and registers the Android Downloads channel. Use a fresh checkout for customized runners. Set your server's PUBLIC_ORIGIN to its HTTPS origin. Enroll a fingerprint or face on the device. Update the server for Beta 8. Enter its trusted HTTPS origin and choose **Next**. After the health and origin check, enter email, then password. Choose **Verify and sign in** and confirm with biometrics. Enter TOTP or a recovery code only when prompted. Choose **Upload files** or **Add photos**. Keep the app open until it confirms completion. Files go to the current folder. Uploads from Photos go to the root. Tap a file to stream a copy to Downloads on Android 10+. The fallback on other platforms supports 32 MiB. Use web Drive for larger downloads there. Resolve filename collisions and incomplete uploads in Drive.

Backup is manual and foreground only. Platform pickers can convert formats or strip location data. Verify your files before removing originals. The session stays in memory and locks when the app enters the background. An active upload may finish before the lock stops the next file. Sign out to revoke the session. After an interrupted sign-out, revoke it in web settings.

## Connect to a computer

Follow the [desktop server guide](https://itspsr.github.io/bharatbox/server.html). Open the configured HTTPS address in the computer browser and sign in. Select **Security settings → Connect Android phone**. On the phone choose **Scan server QR**, compare the displayed address with the browser and select **Use server**. Enter your own credentials. Scanning does not grant access. If the camera is unavailable, enter the same HTTPS origin manually.

The QR carries only a version prefix and the HTTPS origin. No session, password or token is embedded. Hostnames default to HTTPS. Choose **Where do I get a server?** for setup help.

For a previously generated Android project, make sure the main Android manifest includes the CAMERA permission. Existing runners retain their own manifest. Use a fresh checkout for a clean build.
