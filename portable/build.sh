#!/bin/bash
set -eu
mkdir -p dist
node portable/bundle.cjs
node --build-sea portable/sea.json
case "$(uname)" in
 Darwin) codesign --force --sign - "dist/Start BharatBox" ;;
 MINGW*|MSYS*) if [ -f "dist/Start BharatBox" ]; then mv "dist/Start BharatBox" "dist/Start BharatBox.exe"; fi ;;
esac
