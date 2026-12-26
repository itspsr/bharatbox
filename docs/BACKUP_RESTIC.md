# Backup and recovery with Restic

Use three copies, two types of media and one separate/offsite copy when practical. Sync is not a backup. Keep recovery credentials separately and test a restore to a new directory.

## Portable photo library

Install Restic from your OS package manager. Use the existing Backup Drive wizard to initialize and identify a separate drive. The nightly wrapper uses the same verified mirror. Run it with the paths and drive identity you selected:

```sh
./scripts/backup/portable-nightly.sh LIBRARY BACKUP_DRIVE REPOSITORY_ID STATUS_JSON
```

Replace each placeholder with your own local path or ID. The status output must be in an existing private directory.

After a manual successful run, schedule the same command nightly in cron or a systemd timer using your own absolute paths. Set the service to run only while the backup drive is mounted; check its last-success report. Review snapshots and retention before removing any backup. The wrapper runs the existing repository check.

## Full workspace

For a consistent encrypted workspace archive, stop writers and use the existing snapshot procedure in [Backup](BACKUP.md). The wrapper `scripts/backup/workspace-snapshot.sh NEW_ARCHIVE LOCAL_KEY_FILE` does not stop a running server or perform online database backups. Archive a separate copy of that verified backup using your own configured Restic repository.

Optional offsite storage such as R2 or B2 requires your account, private credentials, sufficient storage, retention review and a test restore. Automatic offsite transfer and unattended retention are not provided by this beta. Keep the backup key outside this repository. See [Recovery drill](RECOVERY_DRILL.md). Real drive/offsite operation is Untested.

**हिन्दी:** पहले दूसरी ड्राइव पर बैकअप लें, फिर अलग जगह एक फ़ाइल वापस लाकर जाँचें।
**Hinglish:** Backup banane ke baad restore zaroor try karo.
