#!/bin/bash
set -eu
mkdir -p dist
node_modules/.bin/esbuild portable/server.cjs --bundle --platform=node --outfile=dist/portable.cjs
node --build-sea portable/sea.json
case "$(uname)" in
 Darwin) codesign --force --sign - "dist/Start BharatBox" ;;
 MINGW*|MSYS*) if [ -f "dist/Start BharatBox" ]; then mv "dist/Start BharatBox" "dist/Start BharatBox.exe"; fi ;;
esac
