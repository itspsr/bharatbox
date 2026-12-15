# Desktop snapshots · experimental

Python 3.11+ on Windows or macOS. Run from the project root with a dedicated local folder on a filesystem supporting hard links.

```sh
python desktop/sync.py https://cloud.example.org ./BharatBoxCopies --interval 300
```

Replace the example with your trusted HTTPS origin. For the local Compose server use http://localhost:8080. Use python3 on macOS or py on Windows as needed. Sign in interactively. Remote use requires an already reachable HTTPS server, for example over your private network. This tool does not set up remote networking.

Each pass reads files directly in Drive root or the folder specified by `--folder UUID`. A new current version gets its own local filename containing the version ID. Existing paths are skipped. Local edits, older copies, and deleted server files remain on disk. Subfolders, uploads and deletions are outside this preview. Use a separate destination per account. Check disk space before starting.

Omit the interval for one pass. Ctrl+C stops polling. After network errors or session expiry, run again. Incomplete downloads are discarded on handled errors. Native OS trials are pending.
