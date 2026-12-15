#!/bin/sh
# Read-only feasibility check for a Linux host, including repurposed phones.
set -eu
if [ -n "${ANDROID_ROOT:-}" ] || [ -x /system/bin/getprop ]; then
  echo "Stock Android is a backup client. The server requires a supported Docker host."
  exit 2
fi
if [ "$(uname -s)" != Linux ]; then
  echo "Use Docker Desktop on macOS or Windows. This check targets Linux."
  exit 2
fi
case "$(uname -m)" in
  aarch64|arm64|x86_64) ;;
  *) echo "This preview targets 64-bit ARM or x86 Linux."; exit 2 ;;
esac
command -v docker >/dev/null || { echo "Docker is missing."; exit 1; }
docker info --format 'Engine {{.ServerVersion}} / {{.Architecture}}' || exit 1
docker compose version
docker compose -f "$(dirname "$0")/../compose.yaml" config -q
df -h .
echo "Basic checks passed. Test uploads, restart, restore and sustained operation before relying on the device."
