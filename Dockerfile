# syntax=docker/dockerfile:1
FROM golang:1.26-bookworm AS minio-build
# MinIO RELEASE.2025-10-15T17-29-55Z, pinned to the release commit.
ARG MINIO_VERSION=v0.0.0-20251015172955-9e49d5e7a648
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOBIN=/out go install github.com/minio/minio@${MINIO_VERSION}

FROM debian:bookworm-slim AS storage
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data /home/minio \
    && chown 1000:1000 /data /home/minio
COPY --from=minio-build /out/minio /usr/local/bin/minio
ENV HOME=/home/minio
USER 1000:1000

FROM node:24-bookworm-slim AS app
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY sheets/package*.json sheets/
RUN npm ci --prefix sheets
COPY . .
ARG API_ORIGIN=http://api:4000
ENV API_ORIGIN=${API_ORIGIN}
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && chown -R node:node /app/apps/web/.next
COPY --chmod=0755 <<'ENTRYPOINT' /usr/local/bin/bharatbox-api
#!/bin/sh
set -eu
db_password="$(node -p 'encodeURIComponent(require("node:fs").readFileSync("/run/bharatbox/db/password", "utf8"))')"
export DATABASE_URL="postgresql://bharatbox:$db_password@db:5432/bharatbox"
export AWS_SECRET_ACCESS_KEY="$(cat /run/bharatbox/storage/password)"
if [ -r /run/bharatbox/auth/key ]; then
    export AUTH_ENCRYPTION_KEY="$(cat /run/bharatbox/auth/key)"
fi
exec "$@"
ENTRYPOINT
ENV NODE_ENV=production
USER node
