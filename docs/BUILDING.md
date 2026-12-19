# Reproduce the preview

From a fresh checkout with Node 26, Python 3.10+ and Git Bash on Windows

```sh
npm ci
npm ci --prefix sheets
npm ci --prefix portable
npm run lint
npm run build
npm test
node --test portable/test.mjs
python3 -m unittest portable.test_index
bash portable/build.sh
node portable/server.cjs
```

The native output is in dist. Run python3 -m http.server 8000 --directory docs for static preview. Full server instructions are in INSTALL.md. GitHub Pages uses main/docs. Build on the target system. The Mac job combines both architectures using lipo.

For trusted images only, install Tesseract with eng and hin. Run python3 portable/index_photos.py ./bharatbox_data or append --languages eng for English. Cleartext OCR is stored in the local FTS index and backups. Use sample scans and verify any suggested date manually. No Vault access.

## Android signing

Use the existing release key for upgrades. If this is the first stable key, outside your checkout run

```sh
keytool -genkeypair -v -keystore "$HOME/bharatbox-release.jks" -storetype JKS -alias bharatbox -keyalg RSA -keysize 4096 -validity 10000
```

Back up the key offline. In GitHub Settings → Secrets and variables → Actions add ANDROID_KEY_ALIAS (bharatbox), ANDROID_STORE_PASSWORD and ANDROID_KEY_PASSWORD. Run the following from the checkout with an authenticated GitHub CLI to save the remaining secret without printing it.

```sh
openssl base64 -A -in "$HOME/bharatbox-release.jks" | gh secret set ANDROID_KEYSTORE_BASE64
```

Without a key the workflow produces temporary debug builds. Verify their provenance. Android can reject updates signed with another key. Back up local data before changing installations.

## Apple distribution · manual

Enroll a team for distribution, register the bundle identifier, create a distribution certificate and provisioning profile and export a password-protected p12. Use Xcode Organizer with that identity for TestFlight. For Mac create a Developer ID Application certificate, sign the binary with hardened runtime, recreate and sign the DMG, submit with xcrun notarytool submit using a local keychain profile and --wait, then xcrun stapler staple. Store certificates and API keys outside Git. Apple signing automation is pending. No Apple secrets are consumed by this workflow.

For a future version update all manifests and the changelog. Push a matching v* tag from a passing commit. The workflow publishes a preview with SHA256SUMS and only packages that completed. Check each job and test downloaded files before recommending them.
