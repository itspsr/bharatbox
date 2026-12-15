#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! docker compose up --build --wait --wait-timeout 300; then
  echo "Start Docker with Compose v2 and check port 8080, then retry."
  exit 1
fi
if command -v open >/dev/null; then open http://localhost:8080
elif command -v xdg-open >/dev/null; then xdg-open http://localhost:8080
else echo "Open http://localhost:8080"; fi
