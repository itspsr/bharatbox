# Storage Hub for Windows and macOS

[Installation, startup, family limits and recovery](https://itspsr.github.io/bharatbox/storage.html#desktop)

From the extracted root with Docker Desktop running, use `py -3 desktop/server.py` on Windows or `python3 desktop/server.py` on Mac. Select your dedicated drive and start. Use the same launcher and volume for each restart. The normal server scripts use a different Docker project.

## Pocket Server · copy new files both ways

Use Python 3.11+ and a dedicated folder on NTFS or APFS. Start Browser file access in Beta 13. Browser file access uses unencrypted HTTP. Anyone with the link on your network can read the entire selected Pocket inbox and upload files. Use trusted Wi-Fi only. In the browser upload a folder named Desktop or start with local files.

```sh
python desktop/pocket_sync.py ./Pocket
python desktop/pocket_sync.py ./Pocket --apply --watch
```

Enter the session link at the prompt. First preview, then copy every minute. Only Shared/Desktop is paired. No overwrite, merge or deletion. Existing paths are skipped even if contents differ. Removing one side causes a new copy on the next pass. Stop with Ctrl+C. Windows and macOS hardware validation pending.

## Desktop snapshots · experimental

Python 3.11+ on Windows or macOS. Run from the project root with a dedicated local folder on a filesystem supporting hard links.

```sh
python desktop/sync.py https://cloud.example.org ./BharatBoxCopies --interval 300
```

Replace the example with your trusted HTTPS origin. For the local Compose server use <http://localhost:8080>. Use python3 on macOS or py on Windows as needed. Sign in interactively. Remote use requires an already reachable HTTPS server, for example over your private network. This tool does not set up remote networking.

Each pass reads files directly in Drive root or the folder specified by `--folder UUID`. A new current version gets its own local filename containing the version ID. Existing paths are skipped. Local edits, older copies, and deleted server files remain on disk. Subfolders, uploads and deletions are outside this preview. Use a separate destination per account. Check disk space before starting.

Omit the interval for one pass. Ctrl+C stops polling. After network errors or session expiry, run again. Incomplete downloads are discarded on handled errors. Native OS trials are pending.

## Optional desktop alerts · Beta

Use the desktop companion from main with the optional Python keyring package and a supported operating system credential store. Choose **Alerts**, select a channel and send a test before enabling it. Email requires an SSL mailbox on port 465. Webhooks must accept an HTTPS JSON POST. The Telegram bot needs access to the chosen chat.

The companion sends short status messages for backup failures, low space or disk warnings on a drive refresh, updates and rollbacks. It sends no filenames. Repeated events are suppressed for 15 minutes. Alerts require the companion to stay open. Provider delivery is untested. Never rely on alerts as the only backup check.
