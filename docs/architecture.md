# Architecture

The Compose deployment runs the Next.js web app, a NestJS REST API, PostgreSQL, and MinIO. Open the web app at http://localhost:8080. The web app forwards requests under `/api` to NestJS on the private Compose network. OpenAPI is available at http://localhost:8080/api/docs.

PostgreSQL stores accounts, sessions, and Drive metadata. MinIO stores file bytes and incomplete multipart uploads in a private bucket. PostgreSQL and MinIO have no published host ports. The web port binds to loopback by default. For remote access, configure an HTTPS reverse proxy and set `PUBLIC_ORIGIN` to the exact browser origin, such as `https://box.example.org`.

## First startup

Run `docker compose up --build --wait` in a fresh clone. The same command is available through `./setup.sh`. A one-shot initializer creates random credentials and a TOTP encryption key in three named volumes. The initializer reuses those values on subsequent starts. No local `.env` file is required. The first build compiles MinIO from its [pinned security release](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z) and downloads dependencies for both applications.

If upgrading an installation that predates the credential volumes, keep its existing `.env` through the first start of the new Compose project. The initializer imports its `DB_PASSWORD` and `S3_PASSWORD` so the existing database and object volumes can still be used. Once credentials have been initialized, supplying a different override stops startup. This avoids replacing a database password or losing the key for enrolled authenticators.

Back up PostgreSQL and object data along with the three credential volumes. Encrypt backups containing credentials. Loss of the authentication key prevents the API from decrypting existing TOTP enrollments. Use a coordinated backup window for PostgreSQL metadata and MinIO objects.

## Phase boundaries

Redis and BullMQ enter the deployment with the first background job. A later phase introduces Flutter and a generated OpenAPI client. This file describes the services present in the current Compose stack.
