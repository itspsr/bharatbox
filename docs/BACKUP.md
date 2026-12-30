# Backup and disaster recovery

Use the standard Linux Docker Compose deployment, Bash, GNU coreutils, tar and GnuPG 2.2.7 or later. This cold backup requires downtime. It includes PostgreSQL, local MinIO objects, Redis, database and storage passwords, the TOTP encryption key and the Web Push key pair. Back up external S3 data, custom configuration, TLS certificates and any client recovery keys separately.

## Back up

From the repository root, create a random key once. Keep it outside the repository, separately from your archive. Losing it makes recovery impossible. Store an additional copy in a password manager.

```bash
umask 077
mkdir -p "$HOME/bharatbox-backups"
key="$HOME/bharatbox-recovery.key"
(set -C; openssl rand -hex 32 > "$key")
```

Allow active uploads to finish. Stop all writers, including anything outside Compose. Keep the same Compose project name throughout the backup.

```bash
archive="$HOME/bharatbox-backups/$(date -u +%Y%m%dT%H%M%SZ).tar.gpg"
docker compose stop &&
  bash scripts/snapshot.sh backup "$archive" "$key"
docker compose up --wait
```

Only copy a completed archive off-site after checking the backup command succeeded. Incomplete files end with a random partial suffix. Record the source release, CPU architecture, database major version and container image digests alongside the archive. Rehearse restoration on an isolated host to avoid duplicate notifications.

## Restore into empty volumes

Use a trusted archive on a compatible host with the same source revision and image versions. Keep port 8080 free. Set the archive and key paths to your recovered files.

```bash
export COMPOSE_PROJECT_NAME=bharatbox-recovered
bash scripts/snapshot.sh restore "$archive" "$key" &&
  docker compose up --build --wait
```

Keep that project name for all subsequent Compose commands. The script checks encrypted archive integrity before extraction and refuses nonempty destination volumes. If recovery is interrupted, retry using another new project. Verify TOTP login, download a known document and compare its checksum before redirecting traffic. Never start both copies with live push delivery enabled.

The disposable GitHub Actions test in [restore.mjs](../tests/restore.mjs) creates a TOTP account and uploads random bytes, backs up the stopped stack, restores into new volumes, checks overwrite refusal, then signs in and compares the downloaded bytes.

## Portable encrypted copy · Experimental Linux CLI

Start with a spare, mounted second disk and test photos. Keep the password on a third medium and retain an offline recovery copy. Install restic and Python 3.10+. At the repository root, change these paths first.

```sh
export RESTIC_PASSWORD_FILE="$HOME/.bb-restic-key"
drive=/media/backup
mountpoint -q "$drive" || exit 1
umask 077
test -f "$RESTIC_PASSWORD_FILE" || openssl rand -hex 32 >"$RESTIC_PASSWORD_FILE"
export RESTIC_REPOSITORY="$drive/bharatbox-backup"
restic init
id=$(restic cat config | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')
printf '{"repository":"%s"}\n' "$id" >"$drive/.bharatbox-drive.json"
python3 scripts/mirror.py ./bharatbox_data "$drive" "$id"
restic snapshots
restic restore latest --target "$(mktemp -d)"
```

Initialize only once. Save the expected ID locally. Add `--watch` to the mirror command to back up when the selected disk mounts. It checks the mount, marker and repository, backs up a consistent SQLite snapshot plus immutable photo files and runs restic check. The restored database is under a temporary-directory path inside the restore target. Copy photos.sqlite and the hash files together into a fresh data folder, start offline, compare hashes and open several photos. Keep an independent offsite copy for 3-2-1. Keep the watcher process running for automatic checks.

For a test restore, select a full snapshot ID from the same repository. Use a new destination on your computer.

```sh
python3 scripts/mirror.py ./bharatbox_data "$drive" "$id" --restore ./restored-test --snapshot "$snapshot"
```

Open the restored library separately and compare a sample before changing the original. Physical drive recovery is untested.

## Backup Drive · 2.3 desktop beta

Open Storage Hub, choose **Backup Drive**, select your Portable data folder and the previously prepared backup drive. Enter its saved repository ID. Choose **Backup aur verify**. The latest successful run is shown for this session. Leave the window open to check on connection and every 24 hours.

For recovery, select a different location with enough free space. The wizard restores the latest full copy to a new BharatBox-restored folder. Open a disposable file there before moving any originals. Cancel if you cannot identify the disk.

For selected files, choose **Date aur files chuno**, select a snapshot, filter by name, then choose **Preview aur verify**. Select one or more files. Choose Skip to leave conflicts alone, Keep both to add a second copy, or Overwrite to replace the matching file. Export into a separate folder. In the 3.1 candidate this streams the snapshot catalogue and selected objects instead of staging the entire snapshot. Select an independent destination with sufficient free space. Network drives and disks without hard links may require a local destination.

## Retrying a full restore in the 3.0 preview

On Linux or macOS, the experimental full restore command accepts `--resume`. Choose this option only on a private computer with enough free space for the entire snapshot. It keeps readable partial files in a hidden folder next to the destination. To retry, reconnect the original drive and repeat the command with the same destination, snapshot and option. A different snapshot is rejected.

The recovery folder is removed after a successful restore. If you abandon recovery, stop the process and remove only the matching partial folder after confirming its location. The 3.1 candidate also retains validated partial selected-file exports so that the same snapshot and destination can be retried. Keep the readable partial folder private.

### Retrying a selected export in the preview

Choose the original snapshot, preview your selection, then enable **Resume exports in this private folder** before saving. If interrupted, repeat the same selection and destination. The app checks the snapshot again and compares the partial copy with the original before writing more bytes. It verifies each exported file before replacing an existing copy. A damaged partial copy requires a fresh destination.

This option can leave readable partial files in the chosen folder. Use a private folder with enough space. The initial encrypted-drive restore still needs a temporary copy of the snapshot.

## Practice recovering one photo

Use a disposable Portable library and a separate test drive prepared as described above. Keep your real library disconnected. This exercise tests selected-file export.

1. Create a new practice folder. In Paint or another drawing app, draw a bright triangle on a blank canvas and save it as `triangle.png` there. Keep this original for comparison.
2. Start a fresh Portable instance in a separate writable location. Send the PNG as a file through Photo Drop and open the saved copy. Confirm the name is unchanged.
3. In Backup Drive, select the test library’s data folder and the prepared test disk. Check its repository ID, then run **Backup aur verify**. Stop if verification fails.
4. Choose **Date aur files chuno**, pick that snapshot and search for `triangle.png`. Choose **Preview aur verify**. Select the file and choose **Skip** for conflicts.
5. For selected-file export, create an empty folder named `recovered` inside the practice folder and select it. For a full restore instead, choose a parent folder and let the wizard create the destination.
6. Open both images. From the practice folder, compare the files with one command below.

| System | Command | Passing result |
| --- | --- | --- |
| Windows PowerShell | `(Get-FileHash ./triangle.png).Hash -eq (Get-FileHash ./recovered/triangle.png).Hash` | True with no errors |
| macOS or Linux | `cmp triangle.png recovered/triangle.png && echo Match` | Match |

If either copy is missing or different, keep both copies and check the snapshot and file selection before retrying in a new empty folder. Keep your originals even after a successful test.

Thanks to [@Phantom6Paradise7](https://github.com/itspsr/bharatbox/pull/103) for proposing this drill.
