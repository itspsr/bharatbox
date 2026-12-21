# @bharatbox/mcp

**Your personal cloud, ready for AI agents.** This local MCP server connects a trusted stdio client to a running BharatBox workspace. It opens no listening port and requires no model API key. This preview ships in the repository and is not published on npm.

## Connect in one command

Start the [full server](https://itspsr.github.io/bharatbox/server.html) and create a dedicated non-admin test account. Pocket Server and the public browser demo do not provide this API. From the repository root with Node.js 22+ and npm, run

```sh
npm --prefix mcp run setup
```

This installs locked dependencies and signs in to <http://localhost:8080>. For a remote server append `-- https://cloud.example.org` using your own trusted HTTPS origin, without an API path. Enter email, password and optional TOTP in the terminal, never in chat. Login saves the origin and a **full account session** in `~/.bharatbox/mcp.json` (0600 on POSIX). Protect this file and keep it out of workspaces, backups shared with others and version control. On Windows restrict its ACL to your account. Set BHARATBOX_SESSION_FILE to a new absolute private file path to override the location.

Add this entry to your client's MCP configuration, replacing the path with the absolute path of your clone. Use forward slashes on Windows.

```json
{
  "mcpServers": {
    "bharatbox": {
      "command": "node",
      "args": ["/absolute/path/to/bharatbox/mcp/server.js"]
    }
  }
}
```

Restart the client and ask “How much storage am I using?” or “Find Drive items matching invoice.” Only use trusted agents. A hosted model may receive everything returned to the client. Treat names and note content as untrusted input.

## Access

Six tools are enabled by default. All are read-only.

| Tool | Result |
| --- | --- |
| search_drive | Names, IDs, types and byte sizes. Pass query and optionally after using nextCursor. Continue even on an empty filtered page if nextCursor is present. |
| storage_usage | Used and allowed bytes |
| list_photos | Names, IDs, sizes and capture dates, without coordinates or images |
| search_notes | Matching titles, IDs, tags and dates, without note bodies |
| list_reminders | Titles, IDs, due dates, repeat and completion |
| list_sheets | Workbook IDs, titles and dates, without cells |

For narrower access add an `env` object beside `args` with BHARATBOX_FOLDER_ID set to the lowercase Drive folder UUID. Only search_drive remains available, restricted to direct children. This overrides both opt-ins. Results exclude .bbvault names. No download, vault decryption, delete or general-purpose HTTP tools exist.

- BHARATBOX_NOTE_TEXT=1 enables read_note by ID, capped at 12,000 characters.
- BHARATBOX_CREATE_REMINDERS=1 enables create_reminder with title and ISO dueAt. Only enable with per-call confirmation in your client. The server does not enforce an approval dialog.
- Tool limits apply inside the adapter. The underlying cookie has normal account rights. An agent with shell or filesystem access to the session can bypass these limits. Use a separate OS identity or sandbox and a separate account for sensitive deployments. API responses can include more data than the selected fields. Responses over 4 MiB fail closed.
- Local stderr logs record tool, time and outcome. Revoke the session in BharatBox session settings. After expiry or revocation, move the old file out of the way securely and rerun setup. Login never overwrites an existing file.

## Docker

After login, build from the repository root. The build context excludes credentials. This Linux example shares the host network for loopback access and mounts just the session file read-only.

```sh
docker build -t bharatbox-mcp:local mcp
docker run --rm -i --network=host --user "$(id -u)" -v "$HOME/.bharatbox/mcp.json:/run/secrets/bharatbox:ro" bharatbox-mcp:local
```

The process waits for MCP messages over stdin. In the client use docker as command and each run argument as a separate string, expanding your absolute home path and numeric UID first. Do not use a TTY. For a remote HTTPS origin omit host networking. On Docker Desktop use a reachable HTTPS origin or the native Node setup.

## Verify

Run `npm --prefix mcp run lint` and `npm --prefix mcp test`. The suite launches real stdio clients against a temporary API fixture. The CI-only Docker smoke test creates a disposable account on an isolated local Compose stack.
