# Prepare a Google Photos Takeout export

The 3.1 source candidate includes an optional offline staging command. It does not modify the live BharatBox library, import albums automatically, or delete the original archives.

1. Download your Takeout ZIP parts and keep an independent copy.
2. Choose a new private staging folder on a drive with enough space. Do not choose an existing BharatBox data directory.
3. From the repository root, run Python 3.12 or later:

   ```sh
   python -m scripts.takeout --stage /path/to/new-private-folder part1.zip part2.zip
   ```

4. Review the manifest for staged media, errors, capture times and original album paths. Records for identical file bytes reference the same staged object. Missing or ambiguous sidecar dates are left unset.
5. If interrupted, repeat the same command with the original ZIPs and staging folder. A partially copied file starts again, and successfully staged entries are reused after verification.

The manifest and staged files can contain private names and images. Keep the whole folder private. Import the desired originals manually into your test workspace; album membership and sidecar dates are not automatically applied by the current app. Keep the original export and an independent backup until you verify recovery.

[Known limitations](KNOWN_ISSUES.md) · [Backup and recovery](BACKUP.md).
