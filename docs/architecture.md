# Architecture

The Compose deployment runs the Next.js web app, a NestJS REST API, PostgreSQL, and MinIO. Open the web app at <http://localhost:8080>. The web app forwards requests under `/api` to NestJS on the private Compose network. OpenAPI is available at <http://localhost:8080/api/docs>.

PostgreSQL stores accounts, sessions, and Drive metadata. MinIO stores file bytes and incomplete multipart uploads in a private bucket. PostgreSQL and MinIO have no published host ports. The web port binds to loopback by default. For remote access, configure an HTTPS reverse proxy and set `PUBLIC_ORIGIN` to the exact browser origin, such as `https://box.example.org`.

## Data model and API

| PostgreSQL records | Responsibility |
| --- | --- |
| `users` | Email, password hash, administrator role, quota limits and storage used |
| `sessions` | Account ID, token digest, public session ID, creation time and expiry |
| `account_totp` and `totp_recovery_codes` | Encrypted authenticator secret, enrollment state, last accepted time step, and single-use recovery-code hashes |
| `drive_items` | Owner, parent folder, display name, object key and size |
| `upload_sessions` and `upload_parts` | Owner, destination, intended size, object-store upload reference, and checksums for resuming uploads |

The web app uses `/api/auth/signup` and `/api/auth/login` to obtain an HTTP-only session cookie. Account security settings enroll or disable TOTP under `/api/auth/totp`, and active sessions are available under `/api/auth/sessions`. Administrator-only routes under `/api/admin/users` read account storage usage and update quotas. The API requires an exact matching `Origin` header on browser writes.

A multipart upload reserves capacity in PostgreSQL before accepting data. Each uploaded part has a recorded checksum that lets the browser resume with the same file. Completion publishes a Drive item after the object store acknowledges the upload. Private downloads are served through the API after an ownership check.

## First startup

Run `docker compose up --build --wait` in a fresh clone. The same command is available through `./setup.sh`. A one-shot initializer creates random credentials and a TOTP encryption key in three named volumes. The initializer reuses those values on subsequent starts. No local `.env` file is required. The first build compiles MinIO from its [pinned security release](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z) and downloads dependencies for both applications.

If upgrading an installation that predates the credential volumes, keep its existing `.env` through the first start of the new Compose project. The initializer imports its `DB_PASSWORD` and `S3_PASSWORD` so the existing database and object volumes can still be used. Once credentials have been initialized, supplying a different override stops startup. This avoids replacing a database password or losing the key for enrolled authenticators.

Back up PostgreSQL and object data along with the three credential volumes. Encrypt backups containing credentials. Loss of the authentication key prevents the API from decrypting existing TOTP enrollments. Use a coordinated backup window for PostgreSQL metadata and MinIO objects.

## Provisioning an administrator

Create a regular account through the web app, then grant administrator access from the Docker host:

```sh
docker compose exec api bharatbox-api node dist/admin-cli.js grant ADMIN_EMAIL
```

Use `revoke` in place of `grant` to remove administrator access. The wrapper loads the initialized credentials for that command.

## Phase boundaries

The Drive cleanup worker uses BullMQ to run a bounded scan for overdue uploads. Redis 8 persists its queue on a private network, and PostgreSQL remains authoritative for expiry and quota. The worker rechecks each upload under its row lock, cleans up object storage, and releases the reservation. Redis 8 offers an [AGPLv3 license option](https://redis.io/legal/licenses/). Set `UPLOAD_CLEANUP_INTERVAL_MS` to adjust the default one-minute scan interval. A later phase introduces Flutter and a generated OpenAPI client. This file describes the services present in the current Compose stack.
