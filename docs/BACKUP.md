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

Initialize only once. Save the expected ID locally. Add `--watch` to the mirror command to back up when the selected disk mounts. It checks the mount, marker and repository, backs up a consistent SQLite snapshot plus immutable photo files and runs restic check. The restored database is under a temporary-directory path inside the restore target. Copy photos.sqlite and the hash files together into a fresh data folder, start offline, compare hashes and open several photos. Keep an independent offsite copy for 3-2-1. No automatic drive watcher yet.

For a test restore, select a full snapshot ID from the same repository. Use a new destination on your computer.

```sh
python3 scripts/mirror.py ./bharatbox_data "$drive" "$id" --restore ./restored-test --snapshot "$snapshot"
```

Open the restored library separately and compare a sample before changing the original. Physical drive recovery is untested.

## Backup Drive · 2.3 desktop beta

Open Storage Hub, choose **Backup Drive**, select your Portable data folder and the previously prepared backup drive. Enter its saved repository ID. Choose **Backup aur verify**. The latest successful run is shown for this session. Leave the window open to check on connection and every 24 hours.

For recovery, select a different location with enough free space. The wizard restores the latest full copy to a new BharatBox-restored folder. Open a disposable file there before moving any originals. Cancel if you cannot identify the disk.

For selected files, choose **Date aur files chuno**, select a snapshot, filter by name, then choose **Preview aur verify**. Select one or more files. Choose Skip to leave conflicts alone, Keep both to add a second copy, or Overwrite to replace the matching file. Export into a separate folder. Allow space for a full temporary restore on the computer. Network drives and disks without hard links may require a local destination.

## Sample recovery drill (beginners)

Practice restoring once using a throwaway folder and a synthetic test image before backing up real family photos. Always restore into a brand-new folder so your original folder stays untouched.

### 1. Create a disposable folder and synthetic image

Create a temporary source folder and an empty restore destination outside it, then generate a tiny synthetic image (for example, a 1x1 PNG) and record its SHA-256 checksum.

On Linux or macOS:

```bash
mkdir -p "$HOME/bb-drill-source" "$HOME/bb-drill-restore"
printf '\x89\x50\x4e\x47\x0d\x0a\x1a\x0a\x00\x00\x00\x0d\x49\x48\x44\x52\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90\x77\x53\xde\x00\x00\x00\x0c\x49\x44\x41\x54\x78\x9c\x63\xf8\xff\xff\x3f\x00\x05\xfe\x02\xfe\x0d\xef\x46\xb8\x00\x00\x00\x00\x49\x45\x4e\x44\xae\x42\x60\x82' > "$HOME/bb-drill-source/sample-drill.png"
sha256sum "$HOME/bb-drill-source/sample-drill.png"
```

On Windows PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME\bb-drill-source", "$HOME\bb-drill-restore" | Out-Null
[IO.File]::WriteAllBytes("$HOME\bb-drill-source\sample-drill.png", [Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC'))
Get-FileHash "$HOME\bb-drill-source\sample-drill.png" -Algorithm SHA256
```

### 2. Back up and restore to a fresh destination

1. Point your BharatBox backup flow (either **Backup Drive** in Storage Hub or `scripts/mirror.py`) at `$HOME/bb-drill-source` as the source folder and complete one backup run.
2. Start a restore targeting the fresh empty destination `$HOME/bb-drill-restore` (never restore directly back over `$HOME/bb-drill-source`).

### 3. Compare both copies

Confirm that the restored synthetic image matches the original byte for byte and opens normally in an image viewer.

On Linux or macOS:

```bash
diff -s "$HOME/bb-drill-source/sample-drill.png" "$HOME/bb-drill-restore/sample-drill.png"
sha256sum "$HOME/bb-drill-source/sample-drill.png" "$HOME/bb-drill-restore/sample-drill.png"
```

On Windows PowerShell:

```powershell
cmd /c fc /b "$HOME\bb-drill-source\sample-drill.png" "$HOME\bb-drill-restore\sample-drill.png"
Get-FileHash "$HOME\bb-drill-source\sample-drill.png", "$HOME\bb-drill-restore\sample-drill.png" -Algorithm SHA256
```

Both checksums must match and the byte comparison should report no differences. Once verified, remove both disposable drill folders (`$HOME/bb-drill-source` and `$HOME/bb-drill-restore`).
