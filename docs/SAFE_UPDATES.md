# Safe updates

Never blindly auto-update a beta. Read the release notes, check migration compatibility, and keep a verified independent backup. Preserve the old images and local configuration.

For the standard Compose source checkout only, `./scripts/safe-update.sh --dry-run` explains the operation without modifying anything. After reviewing compatibility, select a new archive path and an existing local backup key, check out the intended source version, and run:

```sh
./scripts/safe-update.sh --compatible-rollback NEW_ARCHIVE LOCAL_KEY_FILE
```

This stops the workspace briefly, verifies a cold snapshot, builds the checkout, checks health, and attempts to restart cached compatible images if startup fails. It does not roll back an incompatible database migration, replace data volumes, or manage custom Compose overlays. For incompatible migrations, follow [Backup](BACKUP.md) and restore into a separate project first. Full live-server update/rollback is Untested. The supplied Compose services opt out of Watchtower by default.

If you already operate Watchtower, set `BB_WATCHTOWER_NOTIFY=true` on the host and recreate the services during a planned maintenance window to apply the labels. BharatBox requests monitoring only. Configure delivery in your existing monitor and verify a test notification. This option does not install Watchtower or schedule upgrades. [Watchtower container selection](https://containrrr.dev/watchtower/container-selection/)

## Recovery from a failed update

The candidate also offers an explicit snapshot rollback option for a standard
named-volume installation:

```sh
./scripts/safe-update.sh --snapshot-rollback NEW_ARCHIVE LOCAL_KEY_FILE
```

If the update cannot become healthy, this mode attempts to recover the verified
pre-update snapshot in a **separate Compose project** using cached images. The
failed project remains stopped with its original volumes intact. Keep both the
backup and the local configuration. The command exits nonzero even when recovery
succeeds, because the attempted update failed. Record the recovered project
name shown in the result. Retain the saved archive's adjacent
`.rollback.compose.yaml` file and include it when managing the recovered
workspace, so Docker does not replace the cached images with current builds.
Do not start both projects on the same port.

The controller has disposable fixtures for successful recovery and restore
failure. A real Docker test with synthetic healthy and failed image variants is
passed in disposable CI at f353247. The opt-in host helper also lets an administrator request an already prepared, operator-selected update. Its new UI integration is being verified. Actual
household/server recovery is **Untested (needs real hardware)**.

After the isolated recovery project is healthy, select that project on the host
and run the optional host helper again to reconcile the saved update receipt.
Do not re-run the failed update automatically. The earlier disposable Docker
rollback test passed; the expanded queued-update drill requires fresh CI.

## Quick guide

**हिन्दी** — अपडेट से पहले अलग बैकअप से फ़ाइल वापस लाकर देखें। अपडेट के बाद लॉगिन और डाउनलोड जाँचें।

**Hinglish** — Update se pehle alag backup se file restore karein. Update ke baad login aur download check karein.
