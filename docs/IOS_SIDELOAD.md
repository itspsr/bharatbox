# iPhone preview

The Flutter runner reuses the Android client and server API. No App Store or TestFlight listing. A simulator build or unsigned archive cannot install directly.

On a Mac install Flutter and Xcode, open mobile, run python3 prepare.py then flutter pub get. Open ios/Runner.xcworkspace. Select a unique bundle ID, your team and a paired test phone. Enable device Developer Mode if prompted. Run the Runner scheme. For distribution, archive using a registered identifier and an appropriate Apple Developer team. Validate and upload using Organizer. For an eligible IPA, import a trusted locally built file in AltStore or Sideloadly with your own signing account. An xcarchive zip is not an IPA. Follow provisioning expiry and device limits.

Use the full server's private address. Choose one photo, keep the app active, verify the original. iOS can suspend background activity. Android folder jobs and Pocket Server are not running on iOS. Use the web workspace for tools missing in the native client.
