# BharatBox

An AGPL-3.0 self-hosted workspace project for files, photos, notes, reminders, and spreadsheets.

This early development checkpoint includes account signup, sign-in, revocable sessions, private folders, resumable uploads, quota checks, authenticated downloads, and a responsive web interface. To resume an interrupted upload, select the same file under its pending upload entry. Phase 1 is still in progress. Keep this deployment local.

![BharatBox Drive in Chromium](docs/drive-preview.png)

## Local setup

Install Docker with Compose v2 and OpenSSL, then run:

```sh
./setup.sh
```

Open http://localhost:8080. The API schema is served at http://localhost:8080/api/docs. The setup script creates distinct database and object-storage passwords in an ignored `.env` file on first run. Keep that file alongside the named database volume for subsequent starts.

## Architecture

Next.js and Tailwind serve the web UI and proxy same-origin API requests to NestJS. PostgreSQL stores accounts, session token hashes, folder and upload metadata, and quota usage. MinIO stores private objects. Compose keeps PostgreSQL, MinIO, and the API on the private application network and binds the web app to loopback.

## Verification

With Node 24 installed, run `npm ci`, `npm test`, and `npm run build`. Once the app is running, run `node --test tests/api.integration.mjs`. After installing Python Playwright and Chromium, run `python tests/browser.py`.

## Roadmap

1. Finish Drive with rename, move, trash, versions, search, previews, and sharing. Add automatic cleanup of abandoned uploads. Add TOTP, administration, compliant production deployment, and PWA installation.
2. Add Notes and Reminders.
3. Add Sheets and test XLSX and CSV round trips.
4. Add Photos and Flutter, starting with Android.
5. Add the private vault and opt-in local AI, then publish v0.1.0.

## Donations

If you love the project and want to support development, you can donate Bitcoin to:

`bc1qgragphxhay3882rktetftvtkwejewskmaxtj64`
