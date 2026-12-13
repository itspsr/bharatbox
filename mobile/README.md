# BharatBox mobile

Use Flutter 3.50.3, Python 3, the Android SDK and Java 17. For iOS use macOS with Xcode and set your development team in the generated Runner project. From this directory run

```sh
python3 prepare.py
flutter pub get
flutter analyze
flutter test
flutter run
```

The preparation script generates runners and registers the Android Downloads channel. Use a fresh checkout for customized runners. Set your server's PUBLIC_ORIGIN to its HTTPS origin. Enroll a fingerprint or face on the device. Update the server for Beta 6. Enter its trusted HTTPS origin and choose **Next**. After the health and origin check, enter email, then password. Choose **Verify and sign in** and confirm with biometrics. Enter TOTP or a recovery code only when prompted. Choose **Upload files** or **Add photos**. Keep the app open until it confirms completion. Files go to the current folder. Uploads from Photos go to the root. Tap a file to stream a copy to Downloads on Android 10+. The fallback on other platforms supports 32 MiB. Use web Drive for larger downloads there. Resolve filename collisions and incomplete uploads in Drive.

Backup is manual and foreground only. Platform pickers can convert formats or strip location data. Verify your files before removing originals. The session stays in memory and locks when the app enters the background. An active upload may finish before the lock stops the next file. Sign out to revoke the session. After an interrupted sign-out, revoke it in web settings.

## Connect to a computer

Follow the [desktop server guide](https://itspsr.github.io/bharatbox/server.html). Open the configured HTTPS address in the computer browser and sign in. Select **Security settings → Connect Android phone**. On the phone choose **Scan server QR**, compare the displayed address with the browser and select **Use server**. Enter your own credentials. Scanning does not grant access. If the camera is unavailable, enter the same HTTPS origin manually.

The QR carries only a version prefix and the HTTPS origin. No session, password or token is embedded. The app assembles the BharatBox layers during a two-second splash and shows a compact animation above the server field. Reduced motion keeps the logo still. Hostnames default to HTTPS. Choose **Where do I get a server?** for setup help. The system launch screen may add startup time.

For a previously generated Android project, make sure the main Android manifest includes the CAMERA permission. Existing runners retain their own manifest. Use a fresh checkout for a clean build.
