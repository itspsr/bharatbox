#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
root="$work/BharatBox.AppDir"
mkdir -p "$root/usr/bin" artifacts
cp 'dist/Start BharatBox' "$root/usr/bin/bharatbox"
cp docs/box.png "$root/bharatbox.png"
cat >"$root/AppRun" <<'RUN'
#!/bin/sh
export BB_DATA="${BB_DATA:-$HOME/bharatbox_data}"
exec "$(dirname "$0")/usr/bin/bharatbox"
RUN
chmod +x "$root/AppRun"
cat >"$root/bharatbox.desktop" <<'DESKTOP'
[Desktop Entry]
Name=BharatBox
Type=Application
Icon=bharatbox
Exec=bharatbox
Categories=Utility;
Terminal=true
DESKTOP
curl -fsSL --retry 3 https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage -o "$work/tool"
printf '%s  %s\n' e8c1169c4af66c3184d7ee110713d4be04befe671fa358e2c1591ee840553b03 "$work/tool" | sha256sum -c -
chmod +x "$work/tool"
out="$PWD/artifacts/BharatBox-$TAG-x86_64.AppImage"
curl -fsSL --retry 3 https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-x86_64 -o "$work/runtime"
printf '%s  %s\n' 617aa77314d57c8b8e4fae9c3f0b35af7b30d5529cb69e98f64f92510ed98a46 "$work/runtime" | sha256sum -c -
ARCH=x86_64 "$work/tool" --appimage-extract-and-run --runtime-file "$work/runtime" "$root" "$out"
chmod +x "$out"
BB_DATA="$work/test" BB_TEST=1 BB_SMOKE=1 timeout 60 "$out" --appimage-extract-and-run
