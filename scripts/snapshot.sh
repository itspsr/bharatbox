#!/usr/bin/env bash
set -euo pipefail
umask 077
fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ $# == 3 && ( $1 == backup || $1 == restore ) ]] ||
  fail 'Usage: bash scripts/snapshot.sh backup|restore ARCHIVE KEY_FILE'
archive=$(realpath -m -- "$2")
key=$(realpath -e -- "$3")
cd "$(dirname "$0")/.."
[[ -f $key && -s $key ]] || fail 'A non-empty key file is required'
grep -Eq "^[[:xdigit:]]{64}$" "$key" && [[ $(awk 'END {print NR}' "$key") == 1 ]] || fail "Expected one 64-digit hexadecimal key"
[[ $archive != "$PWD"/* && $key != "$PWD"/* ]] || fail 'Keep keys and backups outside the repository'
compose=(docker compose -f compose.yaml -f scripts/snapshot.compose.yaml)
active=$("${compose[@]}" ps --status running --status paused -q)
[[ -z $active ]] || fail 'Stop this Compose project before taking or restoring a snapshot'
mkdir -p -m 700 -- "${GNUPGHOME:-$HOME/.gnupg}"
crypt() {
  gpg --no-autostart --batch --no-symkey-cache --pinentry-mode loopback --passphrase-fd 3 "$@" 3<"$key"
}
helper() { "${compose[@]}" run --rm -T --no-deps archive "$1"; }
if [[ $1 == backup ]]; then
  [[ ! -e $archive ]] || fail 'Choose a new archive path'
  partial=$(mktemp -- "$archive.partial.XXXXXXXX")
  helper '
    test -s postgres/PG_VERSION && test -d objects/.minio.sys &&
      test -s db/password && test -s storage/password &&
      test -s auth/key && test -s push/keys.json || exit 1
    exec tar --numeric-owner -cf - postgres objects redis db storage auth push
  ' | crypt --symmetric --s2k-count 65011712 --cipher-algo AES256 --output - >"$partial"
  crypt --decrypt "$partial" | tar -tf - >/dev/null
  mv -n -- "$partial" "$archive"
  [[ ! -e $partial ]] || fail 'Archive destination already exists'
else
  # Verify the encrypted stream and tar structure before writing any volume.
  crypt --decrypt "$archive" | tar -tf - >/dev/null
  crypt --decrypt "$archive" | helper '
    for dir in postgres objects redis db storage auth push; do
      if [ -n "$(ls -A "$dir")" ]; then
        echo "Restore requires empty volumes" >&2
        exit 1
      fi
    done
    exec tar --numeric-owner -xpf -
  '
fi
