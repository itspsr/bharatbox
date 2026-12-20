#!/usr/bin/env bash
set -euo pipefail
test "$(uname -m)" = aarch64
test -x 'dist/Start BharatBox'
work=$(mktemp -d)
dest="$PWD/artifacts"
mkdir -p "$dest"
git init -q "$work"
git -C "$work" fetch -q --depth=1 https://github.com/RPi-Distro/pi-gen.git ac7da68984dee90bee0e581a3dd2af067ec824bd
git -C "$work" checkout -q --detach FETCH_HEAD
stage="$work/stage4/99-bharatbox"
mkdir -p "$stage/files"
install -m755 'dist/Start BharatBox' "$stage/files/bharatbox"
cat >"$stage/files/start" <<'RUN'
#!/bin/sh
set -eu
export BB_DATA="$HOME/bharatbox_data"
export BB_PI=1
umask 077
mkdir -p "$BB_DATA"
exec flock -n "$BB_DATA/.running" /usr/local/lib/bharatbox
RUN
cat >"$stage/files/bharatbox.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=BharatBox Family Cloud
Exec=/usr/local/bin/bharatbox
Terminal=false
DESKTOP
cat >"$stage/00-run.sh" <<'RUN'
#!/bin/bash -eu
install -Dm755 files/bharatbox "$ROOTFS_DIR/usr/local/lib/bharatbox"
install -Dm755 files/start "$ROOTFS_DIR/usr/local/bin/bharatbox"
install -Dm644 files/bharatbox.desktop "$ROOTFS_DIR/etc/xdg/autostart/bharatbox.desktop"
install -Dm644 files/bharatbox.desktop "$ROOTFS_DIR/usr/share/applications/bharatbox.desktop"
RUN
chmod +x "$stage/00-run.sh"
printf '%s\n' avahi-daemon xdg-utils >"$stage/00-packages"
touch "$work/stage2/SKIP_IMAGES" "$work/stage5/SKIP" "$work/stage5/SKIP_IMAGES"
cd "$work"
cat >config <<'CONFIG'
IMG_NAME=BharatBox-Reliability-Beta
TARGET_HOSTNAME=bharatbox
ENABLE_SSH=0
DEPLOY_COMPRESSION=xz
COMPRESSION_LEVEL=2
CONFIG
sudo ./build.sh
cp deploy/*.img.xz "$dest/"
(cd "$dest"; sha256sum *.img.xz >SHA256SUMS)
