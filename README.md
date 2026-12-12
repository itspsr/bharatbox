![BharatBox logo](apps/web/public/icons/bharatbox-192.png)

# BharatBox

[CI](https://github.com/itspsr/bharatbox/actions/workflows/ci.yml) · [License](LICENSE) · [Setup](#local-setup) · [Recovery](docs/backup.md) · [Security](SECURITY.md)

## About

BharatBox is an open-source personal cloud for files, photo albums, offline notes, reminders and spreadsheets. Run it on your own server with Docker Compose. The project is licensed under AGPL-3.0-only.

**Development preview.** Keep the default deployment on localhost. Check [verification status](STATUS.md) before trusting it with important data. Use [encrypted backups](docs/backup.md) and test recovery on a separate project.

![BharatBox Drive in Chromium](docs/drive-preview.png)

## Local setup

Install Docker with Compose v2. From a fresh clone, run:

```sh
docker compose up
```

Open [BharatBox](http://localhost:8080) and create an account. For a background start that waits for health checks, run `./setup.sh`. Compose initializes distinct database, object-storage, and authenticator-encryption secrets in named volumes. Keep those volumes with your data and backups.

## How to use it

- Open Security settings to enroll an authenticator app, save your single-use recovery codes, or revoke a session.
- Create a folder from Drive and open it to upload into that folder. Use the file picker or drag in a file.
- After an interruption, select the original file under its pending upload entry. BharatBox checks the previously received parts before sending the remaining ones.
- Select a filename to download it. Cancel a pending upload to release its reserved quota. The cleanup worker expires idle uploads after 24 hours.
- Use a file or folder’s actions to rename, move, or send it to Trash. Restore a trashed item to its original folder or choose another destination.
- Open **Version history** to upload a replacement, download an earlier version, or make it current again. Retained versions count toward the account quota.
- For public sharing, choose **Share**, set an optional password and expiry, then copy the generated link. Revoke the link from the same dialog.
- Use **Preview** for supported text and raster images. Other files can be downloaded.

## Notes and Reminders

Open **Notes** to write paragraphs, add checklist items, apply bold or italic formatting, tag notes, and pin favorites. Search matches notes and tags. Once the workspace is open, you can continue editing offline. Reconnect with the same account to sync pending changes. When another device edits the same note, compare the two versions and choose which one to keep.

Open **Reminders** to set a due date in your device’s local time. Choose once, daily, or weekly. Repeats use fixed elapsed intervals, so local clock time can shift across daylight saving changes. Completing a repeat pauses the series. The inbox lists the most recent 100 occurrences. Browser notifications are optional.

## Sheets

Open **Sheets**, name your workbook and use the plus button to add tabs. Try `=SUM(A1:A5)`. Save before switching views. Reopen from the workbook list. **Chart A/B** uses up to 100 labels and numeric values from columns A and B. Click again to hide it.

CSV exports the active sheet with formula escaping. XLSX transfers basic values and formulas across tabs. Styling, macros, embedded charts and complex types can be lost. Keep originals and import only trusted workbooks. Imports are limited to 2 MB and 50,000 populated cells. API requests are capped at 2 MiB.

## Photos and mobile

Upload JPEG, PNG, GIF or WebP images to Files, then open **Photos**. Index images to read available EXIF metadata and find byte-identical duplicates. The limit is 32 MiB and 50 megapixels per image. Opening a map link sends those coordinates to OpenStreetMap. Shared albums expose preview images to anyone with the link.

The [Flutter companion](mobile/README.md) supports foreground photo selection. Keep it open during transfer. Physical device validation is pending.

## Vault and local analysis

Open **Vault**, download a recovery key and store it separately. Select that key, choose a file up to 32 MiB and enter a unique passphrase twice. The browser encrypts the file before uploading it to Files. To recover it, download the .bbvault file, then open Vault and choose either decryption method. Losing both credentials makes recovery impossible. Ordinary Drive files are outside Vault.

[Optional local photo analysis](ai/README.md) runs separately and requires your own models.

## Administration

Choose **हिन्दी** for Hindi sign-in, navigation and common Drive actions. Detailed editors still use English. Under **Security settings**, choose **Load latest activity** to inspect your last 100 account changes. The database records change categories and times, including background operations. Activity records are retained until account removal. They contain no document text or session tokens.

After the operator creates an account in the web app, grant that account admin access from the Docker host:

```sh
docker compose exec api bharatbox-api node dist/admin-cli.js grant admin@example.com
```

Use the account's actual email in the command. Admin access lets the operator review per-user usage and change storage limits from the web app.

## Architecture

Next.js and Tailwind serve the web UI and proxy same-origin API requests to NestJS. PostgreSQL stores account, session, upload, and quota records. MinIO stores private objects. Compose keeps the data services and API on a private network. The web app binds to loopback by default.

See the [deployment architecture](docs/architecture.md) for volume and upgrade details. The [API documentation](http://localhost:8080/api/docs) is available when BharatBox is running. See [project status](STATUS.md), [decisions](DECISIONS.md), [bugs](BUGS.md), and [blockers](BLOCKERS.md).

## Verification

With Node 24 installed, run:

```sh
npm ci
npm ci --prefix sheets
npm run lint
npm run build
npm test
```

With Compose running, run `node --test tests/*.integration.mjs`. Install Python Playwright and Chromium to run `python tests/browser.py`.

## Roadmap

| Phase | Scope |
| --- | --- |
| P1 | Foundation and auth |
| P2 | Drive |
| P3 | Notes and Reminders |
| P4 | Sheets |
| P5 | Photos and Flutter |
| P6 | AI, vault, and security |
| P7 | v0.1.0 release |

## First test

Use a test account to create a private folder and upload a sample file. Sign out and back in to check that you can retrieve it.

[Local setup](#local-setup) · [Explore more projects by Pratik Kumar](https://itspsr.github.io/projects.html#start-here)

## Donations

If you love the project and want to support development, you can donate Bitcoin to:

`bc1qgragphxhay3882rktetftvtkwejewskmaxtj64`
