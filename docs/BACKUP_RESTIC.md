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

Optional offsite storage such as R2 or B2 requires your account, private credentials, sufficient storage, retention review and a test restore. Scheduled online offsite backup is available through the host-side scheduler described below; repository retention remains explicit and guarded. Keep the backup key outside this repository. See [Recovery drill](RECOVERY_DRILL.md). Real drive/offsite operation is Untested.

**हिन्दी:** पहले दूसरी ड्राइव पर बैकअप लें, फिर अलग जगह एक फ़ाइल वापस लाकर जाँचें।
**Hinglish:** Backup banane ke baad restore zaroor try karo.

## Online workspace export (Beta)

Use Python 3.11 or newer from the Compose project directory. Choose an initialized Restic repository on a separate mounted drive or an S3 or rclone destination. Keep access details in the local service environment. Verify the mount first and allow private temporary space for a full copy.

1. Run `python -m scripts.backup.online backup` and keep the returned snapshot ID.
2. Run `python -m scripts.backup.online check` for a full repository read. This can incur traffic charges on hosted storage.
3. Run `python -m scripts.backup.online recover --snapshot SNAPSHOT_ID --destination NEW_DIRECTORY` using a new directory on a trusted disk. Check the extracted copy before any switchover.

A Linux host scheduler can run an interval-based job with a private report directory and the same local Restic environment:

```sh
python -m scripts.backup.schedule --report /private/reports/backup.json --mount /mnt/backup --now
```

For an S3-compatible or rclone repository omit `--mount`. For a local repository, the selected mount must be present. After a manual restore drill, schedule the same command without `--now` each hour using your local scheduler and private environment. The wrapper runs a backup when the last success is at least 24 hours old, checks the repository weekly, avoids concurrent runs and records the last attempt, last success, next due time and outcome. Failure is retried on the next scheduler invocation. Mount the report directory read-only using the existing health overlay to see those dates in the admin dashboard. The first weekly read may take a long time or incur provider charges.

The export includes a logical database dump with account and settings data and the file versions listed at snapshot time. In-flight uploads and host configuration are outside this export. Extraction does not replace live data or start a new server. Keep the cold backup until you have rehearsed full recovery. Opt-in host-connected administrator controls can request backups, checks, snapshot listing and recovery into a new directory, including selected immutable file versions. They do not replace live data. Enable the host helper and review the candidate CI before relying on these new controls. Real R2 and B2 destinations are Untested.

**हिन्दी** — बैकअप अलग ड्राइव पर रखें और नई जगह पर वापस लाकर जाँचें।

**Hinglish** — Backup alag drive par rakhein aur naye folder mein restore karke dekhein.

## Administrator backup controls (Beta)

On a Linux Compose host, configure a Restic destination and private local
environment as above. Create private, existing state and recovery directories.
Run the optional helper once from the project directory, then schedule it every
five minutes using your local service scheduler:

```sh
python -m scripts.host_operations --state-dir /private/state --backup-report /private/reports/backup.json --mount /mnt/backup --recovery-dir /mnt/recovery
```

Omit the mount argument for a remote repository. If notifications are already
configured locally, also pass an existing private alert report path using
`--alert-state`. Use the administrator health panel to enable the daily schedule,
request a backup or repository check, refresh snapshot selection, or recover
into a new host directory. Do not run two independent backup schedulers.

Selective recovery needs the immutable file version IDs from the snapshot
catalog. Allow space for a full temporary export even for a selective recovery.
Check the recovered files before importing anything manually. The helper
does not replace live data, configure provider accounts, or import a restored
workspace automatically. New controls are beta; actual hardware and live
provider testing remain pending.

## Fresh workspace recovery (Beta source candidate)

After extracting a verified **full** snapshot, a Linux Compose operator can import it into a new loopback-only project. Keep the independent cold backup and original recovery material locally. The new importer refuses existing project names and volumes, validates every original, restores the database, and starts only the interactive workspace; old sessions are signed out, and background workers and host automation are not started. It does not overwrite the source workspace.

The operator needs the original private server recovery material from the independent backup. Use a new project name beginning with `bb-recovery-`, a free local port other than 8080, and the recovered export directory. See `python -m scripts.backup.online_restore --help` locally. Never send private credentials through support messages. Sign in locally, compare sample files with the originals, and review settings before any switchover. Disposable CI at ad22a589 verified import into a fresh Compose project from MinIO: 128 original objects matched, application login and multipart download succeeded, and the source workspace remained unchanged. Actual server recovery and R2/B2 remain Untested.

The online host scheduler also supports explicitly enabled retention. Set the local service variable `BB_ONLINE_RETENTION=7,4,12` to keep daily, weekly and monthly snapshots. It checks the repository before the weekly retention run, preserves at least two snapshots per group and does not automatically prune repository data. The health panel displays the last applied policy. Leave it unset to disable automatic retention; review an independent copy before setting a policy.

## Select a destination and schedule

Open **Security settings → Load health → Backup and recovery** as an
administrator. Pick a configured destination, choose an hour in UTC or a
rolling 24-hour interval, and save. For 02:30 in India choose 21:00 UTC.
Enable automatic backup separately. The first run on a new destination
can start immediately. Later runs use the selected schedule. A missed
night is caught up on the next host check.

The default uses the existing Restic configuration. To offer more choices,
configure initialized repositories in the host service environment with
`BB_REPOSITORY_USB`, `BB_REPOSITORY_S3` or `BB_REPOSITORY_RCLONE`. Use an
absolute directory on the configured mount, an S3-compatible repository
or an rclone repository respectively. These choices use the host's existing
Restic password file and provider configuration. Check access locally first.
Never enter provider credentials in the browser.

Choose **Keep all snapshots** to suspend automatic retention, or leave
it off to use the host policy. Switching destinations changes the target
for scheduled and manual operations. Refresh the snapshot list and verify
a restore after each change. Full workspace import remains a separate
operator task in a fresh project. Real R2 and B2 delivery remains untested.

**हिन्दी** — बैकअप का स्थान और UTC समय चुनें, सहेजें और स्वचालित बैकअप चालू करें। स्थान बदलने के बाद नई सूची से एक फ़ाइल वापस लाकर देखें।

**Hinglish** — Destination aur UTC time save karke automatic backup chalu karein. Destination badalne ke baad snapshots refresh karke ek file restore karein.
