#!/bin/sh
# Keep an existing .env and initialized volumes; no destructive uninstall.
set -eu
cd "$(dirname "$0")"
umask 077
mode=local
mode_set=0
domain=
db_path=
data_path=
dry=0
stop=0
yes=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --dry-run) dry=1;;
    --uninstall) stop=1;;
    --yes) yes=1;;
    --mode) shift; [ "$#" -gt 0 ] || exit 2; mode=$1; mode_set=1;;
    --domain) shift; [ "$#" -gt 0 ] || exit 2; domain=$1;;
    --db-path) shift; [ "$#" -gt 0 ] || exit 2; db_path=$1;;
    --data-path) shift; [ "$#" -gt 0 ] || exit 2; data_path=$1;;
    --help) printf '%s\n' 'Usage: ./install.sh [--mode local|caddy|tailscale] [--domain hostname] [--db-path SSD_DIRECTORY --data-path HDD_DIRECTORY] [--yes] [--dry-run] [--uninstall]'; exit;;
    *) echo 'Unsupported argument. Use --help.' >&2; exit 2;;
  esac
  shift
done
if [ "$dry" = 0 ] && [ "$stop" = 0 ] && [ "$yes" = 0 ] && [ -t 0 ]; then
  if [ "$mode_set" = 0 ]; then
    printf 'Choose access: [1] local (default), [2] Caddy HTTPS, [3] Tailscale: '
    read -r choice
    case "$choice" in ''|1) mode=local;; 2) mode=caddy;; 3) mode=tailscale;; *) echo 'Invalid choice.' >&2; exit 2;; esac
  fi
  if [ "$mode" != local ] && [ -z "$domain" ]; then printf 'Your HTTPS hostname: '; read -r domain; fi
  if [ -z "$db_path$data_path" ]; then
    printf 'Use separate empty app/database SSD and file-data HDD directories? [y/N] '
    read -r choice
    case "$choice" in y|Y|yes|YES)
      printf 'Absolute SSD database directory: '; read -r db_path
      printf 'Absolute HDD data directory: '; read -r data_path;;
    esac
  fi
fi
if { [ -n "$db_path" ] && [ -z "$data_path" ]; } || { [ -n "$data_path" ] && [ -z "$db_path" ]; }; then
  echo 'Choose both storage paths.' >&2; exit 2
fi
case "$mode" in local|caddy|tailscale) ;; *) echo 'Select local, caddy or tailscale; see Cloudflare guide for share-only publishing.' >&2; exit 2;; esac
if [ "$mode" != local ]; then
  printf '%s' "$domain" | grep -Eq '^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$' || { echo 'Provide a valid domain hostname.' >&2; exit 2; }
fi
if [ "$mode" = local ]; then origin=http://localhost:8080; else origin=https://$domain; fi
set -- -f compose.yaml -f deploy/compose.polish.yaml
if [ "$mode" = caddy ]; then set -- "$@" -f deploy/caddy/compose.yaml; fi
if [ -n "$db_path" ]; then set -- "$@" -f deploy/compose.storage.yaml; fi
if [ "$dry" = 1 ]; then
  printf 'Dry run: %s; URL %s; no files or containers changed.\n' "$mode" "$origin"
  if [ -n "$db_path" ]; then echo 'Separate data directories selected; checked before setup.'; fi
  exit 0
fi
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
  echo 'Install Docker and Compose v2, then try again.' >&2; exit 1
fi
if [ "$stop" = 1 ]; then
  docker compose "$@" stop
  echo 'Server stopped. All data and local configuration are retained.'
  exit 0
fi
command -v python3 >/dev/null || { echo 'Python 3 is required for private local setup.' >&2; exit 1; }
if [ "$yes" = 0 ] && [ -t 0 ]; then
  printf 'Set up the full workspace at %s? [y/N] ' "$origin"
  read -r confirm
  case "$confirm" in y|Y|yes|YES) ;; *) echo 'Cancelled.'; exit 0;; esac
fi
# Validate the port on a new install; Compose remains the final authority.
if [ -z "$(docker compose -f compose.yaml ps -q web 2>/dev/null)" ]; then
  python3 - <<'PY'
import socket
with socket.socket() as sock:
    try: sock.bind(('127.0.0.1',8080))
    except OSError: raise SystemExit('Port 8080 is in use. Stop the conflicting service first.')
PY
fi
# Compose-generated secrets for an already initialized project must never be replaced.
# Check for existing credential volumes before creating an environment file.
existing=0
project=$(docker compose -f compose.yaml config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["name"])')
if [ -z "$project" ]; then echo 'Cannot determine Compose project.' >&2; exit 1; fi
volumes=$(docker volume ls --filter "label=com.docker.compose.project=$project" --format '{{.Name}}') || {
  echo 'Cannot inspect existing storage. Setup cancelled.' >&2; exit 1
}
if printf '%s\n' "$volumes" | grep -Eq '(^|_)(db-credentials|storage-credentials|auth-credentials)$'; then existing=1; fi
python3 scripts/install_env.py "$origin" "$mode" "$domain" "$existing" "$db_path" "$data_path"
docker compose "$@" config -q
docker compose "$@" up --build --wait
curl -fsS --max-time 10 http://127.0.0.1:8080/api/health >/dev/null
printf 'Your server is ready locally. Open %s\n' "$origin"
printf '%s\n' 'Sign in and open Settings to pair a phone. For a remote domain, verify HTTPS from a second device.'
