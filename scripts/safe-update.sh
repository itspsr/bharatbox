#!/bin/sh
# Operates on the current checkout. Keep the verified snapshot and old images.
set -eu
umask 077
cd "$(dirname "$0")/.."
case "${1:-}" in
  --dry-run) echo 'Dry run: stop writers, verified cold snapshot, cache existing image IDs, build and health-check. No changes made.'; exit 0;;
esac
if [ "$#" != 3 ] || [ "$1" != "--compatible-rollback" ]; then
  echo 'Usage: safe-update.sh --compatible-rollback NEW_ARCHIVE LOCAL_KEY_FILE (only after reviewing migration compatibility)' >&2; exit 2;
fi
archive=$2
key=$3
if [ -e "$archive" ] || [ ! -f "$key" ]; then
  echo 'Choose a new backup archive and an existing local key.' >&2; exit 2
fi
command -v docker >/dev/null || exit 1
# Require an initialized project and a cached image for each existing service.
rollback=$(mktemp)
trap 'rm -f "$rollback"' EXIT HUP INT TERM
printf 'services:\n' >"$rollback"
services=
for service in api web worker media storage db redis; do
  container=$(docker compose ps -a -q "$service" 2>/dev/null || :)
  [ -n "$container" ] || continue
  image=$(docker inspect --format '{{.Image}}' "$container")
  case "$image" in sha256:*) ;; *) echo 'Cannot identify the existing image.' >&2; exit 1;; esac
  tag="bharatbox-local/rollback-$service:$(date +%s)"
  docker image tag "$image" "$tag"
  printf '  %s:\n    image: %s\n' "$service" "$tag" >>"$rollback"
  services="$services $service"
done
[ -n "$services" ] || { echo 'No existing project found.' >&2; exit 1; }
docker compose stop
# No automatic deletion or replacement of data volumes. Existing backup engine
# refuses active writers and verifies the encrypted archive.
if ! bash scripts/snapshot.sh backup "$archive" "$key"; then
  docker compose start || :
  echo 'Backup failed; update cancelled.' >&2; exit 1
fi
if docker compose up --build --wait && curl -fsS --max-time 10 http://127.0.0.1:8080/api/health >/dev/null; then
  echo 'Update healthy. Retain the verified backup and rollback images.'
  exit 0
fi
docker compose stop
# shellcheck disable=SC2086 # services is a fixed allowlist assembled above.
if docker compose -f compose.yaml -f "$rollback" up --no-build --wait $services; then
  echo 'Cached compatible images restored; verify your data before reopening access.' >&2
else
  docker compose stop || :
  echo 'Rollback health failed. Keep the backup and restore into a separate project.' >&2
fi
exit 1
