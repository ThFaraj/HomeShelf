#!/usr/bin/env bash
# Builds the store packages: store/HomeShelf-<version>.zip (Chrome, Brave) and store/HomeShelf-<version>-firefox.zip
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(python3 -c 'import json; print(json.load(open("manifest.json"))["version"])')
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -r LICENSE manifest.json background.js shared newtab sidepanel panel icons "$tmp/"
pack() { rm -f "$1"; (cd "$tmp" && zip -qrX "$1" .); echo "$1"; }
pack "$PWD/store/HomeShelf-$version.zip"
python3 store/firefox-manifest.py manifest.json > "$tmp/manifest.json"
pack "$PWD/store/HomeShelf-$version-firefox.zip"
