# BharatBox mobile

Use Flutter 3.50.3, Python 3, the Android SDK and Java 17. For iOS use macOS with Xcode and set your development team in the generated Runner project. From this directory run

```sh
python3 prepare.py
flutter pub get
flutter analyze
flutter test
flutter run
```

The preparation script creates missing Android and iOS runners and leaves existing ones alone. Set your server's PUBLIC_ORIGIN to its HTTPS origin. Enroll a fingerprint or face on the device. Enter that same trusted origin, email, password and optional TOTP or recovery code. Choose **Verify and sign in**, then **Upload files** or **Add photos**. Keep the app open until it confirms completion. Files go to the current folder. Uploads from Photos go to the root. Tap a file to save a copy up to 32 MiB. For larger downloads use web Drive. Resolve filename collisions and incomplete uploads in Drive.

Backup is manual and foreground only. Platform pickers can convert formats or strip location data. Verify your files before removing originals. The session stays in memory and locks when the app enters the background. An active upload may finish before the lock stops the next file. Sign out to revoke the session. After an interrupted sign-out, revoke it in web settings.

## Connect to a computer

Follow the [desktop server guide](https://itspsr.github.io/bharatbox/server.html). Open the configured HTTPS address in the computer browser and sign in. Select **Security settings → Connect Android phone**. On the phone choose **Scan server QR**, compare the displayed address with the browser and select **Use server**. Enter your own credentials. Scanning does not grant access. If the camera is unavailable, enter the same HTTPS origin manually.

The QR carries only a version prefix and the HTTPS origin. No session, password or token is embedded. The app shows the branded splash for two seconds after Flutter starts. The system launch screen may add startup time.

For a previously generated Android project, make sure the main Android manifest includes the CAMERA permission. Existing runners retain their own manifest. Use a fresh checkout for a clean build.
