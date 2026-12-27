# syntax=docker/dockerfile:1
FROM golang:1.26-bookworm@sha256:d82c8c8dab5c865232fec0667bc1d1e7796800739ec1cac0c9ba88dd744adeb0 AS minio-build
# MinIO RELEASE.2025-10-15T17-29-55Z, pinned to the release commit.
ARG MINIO_VERSION=v0.0.0-20251015172955-9e49d5e7a648
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOBIN=/out go install github.com/minio/minio@${MINIO_VERSION}

FROM debian:bookworm-slim@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c AS storage
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data /home/minio \
    && chown 1000:1000 /data /home/minio
COPY --from=minio-build /out/minio /usr/local/bin/minio
ENV HOME=/home/minio
USER 1000:1000

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS app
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

FROM app AS app-media
ENV TMPDIR=/home/node/bb-media-work
USER root
RUN install -d -m 700 -o node -g node /home/node/bb-media-work && apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
USER node

FROM app AS default-app
