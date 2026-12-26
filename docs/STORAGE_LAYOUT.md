# Separate the app and data drives

A recommended home setup is a small SSD for the operating system and database, plus a larger HDD/SSD for file data, and an independent backup drive.

For a new, empty Compose project only, create empty, accessible subdirectories on the intended mounted drives. The Linux/macOS installer prompts for both paths, or accepts `--db-path SSD_DIRECTORY --data-path HDD_DIRECTORY`. It refuses existing data and requires the same paths on subsequent runs. Alternatively, set the two directory paths shown in `deploy/compose.storage.yaml` in your private local configuration, then start with:

```sh
docker compose -f compose.yaml -f deploy/compose.storage.yaml config -q
docker compose -f compose.yaml -f deploy/compose.storage.yaml up -d --build --wait
```

Make sure the directory ownership matches the running database and storage services. Do not use world-writable permissions. Verify the mounts actually point to the intended disks before uploading. Do not attach this overlay to an initialized project to migrate data; follow [backup and recovery](BACKUP.md) and validate a copy first. Physical external-drive and RAID behavior remains Untested.

**हिन्दी:** SSD पर ऐप, अलग HDD पर फ़ाइलें, और दूसरी ड्राइव पर बैकअप।
**Hinglish:** Existing library ko seedha naye mount se replace mat karo.
