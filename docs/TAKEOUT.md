# Import Google Photos Takeout into a test library

The 3.1 source candidate separates private preparation from upload. Only the second step writes to your full server account. Keep the original export and an independent backup until you verify recovery.

## Prepare the ZIPs offline

1. Download your Takeout ZIP parts and keep an independent copy.
2. Choose a new private staging folder on a drive with enough space. Do not choose an existing BharatBox data directory.
3. From the repository root, run Python 3.12 or later:

   ```sh
   python -m scripts.takeout --stage /path/to/new-private-folder part1.zip part2.zip
   ```

4. Review the manifest for staged media, errors, capture times and original album paths. Records for identical file bytes reference the same staged object. Missing or ambiguous sidecar dates are left unset.
5. If interrupted, repeat the same command with the original ZIPs and staging folder. A partially copied file starts again, and successfully staged entries are reused after verification.

The manifest and staged files can contain private names and images. Keep the folder private. The upload step considers every staged photo in this folder, including those from earlier runs. Use a separate folder for each account.

## Upload to the full server

Use a test account on a matching 3.1 server. Portable and Pocket Server do not offer this import. For a server running on the same computer, use the following command.

```sh
python -m scripts.takeout_import --stage /path/to/new-private-folder --server http://localhost:8080
```

For a remote server, use its trusted HTTPS address. Check the destination before entering your account details in the terminal. Never paste them into a command or a support report.

- Photos supports JPEG, PNG, GIF and WebP up to 32 MiB and 50 megapixels. Videos, HEIC and other unsupported entries remain staged and are reported. A photo that fails server validation after upload may remain in Drive for inspection.
- Each verified photo is checked against the original bytes. Existing matches in your visible library are reused when the server has an upload fingerprint. Older files without fingerprints may need manual duplicate review.
- Takeout folder paths become private albums named after the final folder. Existing albums with the same display name stay separate. Keep imported albums private during retries. A shared destination stops the affected entry.
- The importer retains an existing capture time. Otherwise it uses an unambiguous sidecar date, then embedded photo metadata. Review reported date conflicts and missing dates using the archive and entry numbers.
- If interrupted, repeat the same command. It checks completed photos again and resumes matching saved parts. Allow extra space for pending uploads. Review failed entries in Drive before removing any copies.

Check a few album memberships, dates and downloaded originals before using the result.

[Known limitations](KNOWN_ISSUES.md) · [Backup and recovery](BACKUP.md).
