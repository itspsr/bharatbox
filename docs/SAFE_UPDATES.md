# Safe updates

Never blindly auto-update a beta. Read the release notes, check migration compatibility, and keep a verified independent backup. Preserve the old images and local configuration.

For the standard Compose source checkout only, `./scripts/safe-update.sh --dry-run` explains the operation without modifying anything. After reviewing compatibility, select a new archive path and an existing local backup key, check out the intended source version, and run:

```sh
./scripts/safe-update.sh --compatible-rollback NEW_ARCHIVE LOCAL_KEY_FILE
```

This stops the workspace briefly, verifies a cold snapshot, builds the checkout, checks health, and attempts to restart cached compatible images if startup fails. It does not roll back an incompatible database migration, replace data volumes, or manage custom Compose overlays. For incompatible migrations, follow [Backup](BACKUP.md) and restore into a separate project first. Full live-server update/rollback is Untested. Watchtower is not enabled by default.
