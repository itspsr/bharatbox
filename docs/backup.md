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
