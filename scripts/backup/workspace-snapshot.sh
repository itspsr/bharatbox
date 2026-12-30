#!/bin/sh
# Consistent cold backup; never stop a running server without operator intent.
set -eu
[ "$#" = 2 ] || { echo 'Usage: workspace-snapshot.sh NEW_ARCHIVE LOCAL_KEY_FILE' >&2; exit 2; }
cd "$(dirname "$0")/../.."
bash scripts/snapshot.sh backup "$1" "$2"
