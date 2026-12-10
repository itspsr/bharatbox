#!/bin/sh
set -eu
cd "$(dirname "$0")"
docker compose version >/dev/null
if [ ! -e .env ]; then
  umask 077
  password="$(openssl rand -hex 32)"
  storage_password="$(openssl rand -hex 32)"
  (set -C; printf 'DB_PASSWORD=%s\nS3_PASSWORD=%s\nPUBLIC_ORIGIN=http://localhost:8080\n' "$password" "$storage_password" > .env)
fi
docker compose up --build -d
