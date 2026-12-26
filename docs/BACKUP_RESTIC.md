# Backup and recovery with Restic

Use three copies, two types of media and one separate/offsite copy when practical. Sync is not a backup. Keep recovery credentials separately and test a restore to a new directory.

## Portable photo library

Install Restic from your OS package manager. Use the existing Backup Drive wizard to initialize and identify a separate drive. The nightly wrapper uses the same verified mirror. Run it with the paths and drive identity you selected:

```sh
./scripts/backup/portable-nightly.sh LIBRARY BACKUP_DRIVE REPOSITORY_ID STATUS_JSON
```

Replace each placeholder with your own local path or ID. The status output must be in an existing private directory.

After a manual successful run, schedule the same command nightly. Example personal crontab (replace every path/ID; the local environment file is private):

```cron
RESTIC_PASSWORD_FILE=/private/restic-password-file
0 2 * * * cd /home/user/bharatbox && ./scripts/backup/portable-nightly.sh /path/library /mnt/backup REPOSITORY_ID /private/reports/backup.json
```

For systemd, create a local oneshot service with `ConditionPathIsMountPoint=/mnt/backup`, `WorkingDirectory=/home/user/bharatbox`, `EnvironmentFile=/private/backup.env` and `ExecStart=/home/user/bharatbox/scripts/backup/portable-nightly.sh LIBRARY BACKUP_DRIVE REPOSITORY_ID STATUS_JSON`. In its companion timer use `OnCalendar=daily` and `Persistent=true`. Replace all placeholders, run the service manually first, and enable its timer only after a successful restore drill. Configure the recovery credential locally using your Restic password file. The mirror refuses an incorrect/unmounted drive and checks the repository.

For optional 7 daily, 4 weekly and 12 monthly snapshots, preview first:

```sh
python -m scripts.backup.retention LIBRARY BACKUP_DRIVE REPOSITORY_ID
```

The command checks the repository and reports only the number of snapshots selected. Use `--apply` only after reviewing the plan and confirming an independent copy. It never prunes repository data automatically. Do not schedule retention blindly during beta testing.

## Full workspace

For a consistent encrypted workspace archive, stop writers and use the existing snapshot procedure in [Backup](BACKUP.md). The wrapper `scripts/backup/workspace-snapshot.sh NEW_ARCHIVE LOCAL_KEY_FILE` does not stop a running server or perform online database backups. Archive a separate copy of that verified backup using your own configured Restic repository.

Optional offsite storage such as R2 or B2 requires your account, private credentials, sufficient storage, retention review and a test restore. Automatic offsite transfer is not provided by this beta; retention is explicit and guarded. Keep the backup key outside this repository. See [Recovery drill](RECOVERY_DRILL.md). Real drive/offsite operation is Untested.

**हिन्दी:** पहले दूसरी ड्राइव पर बैकअप लें, फिर अलग जगह एक फ़ाइल वापस लाकर जाँचें।
**Hinglish:** Backup banane ke baad restore zaroor try karo.
