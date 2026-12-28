#!/usr/bin/env bash
# Builds the packages in store/: HomeShelf-<version>-chrome.zip (also for Brave), -firefox.zip and -ladybird.zip.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(python3 -c 'import json; print(json.load(open("manifest.json"))["version"])')
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -r LICENSE manifest.json background.js shared newtab sidepanel panel icons "$tmp/"
pack() { rm -f "$1"; (cd "$tmp" && zip -qrX "$1" .); echo "$1"; }
pack "$PWD/store/HomeShelf-$version-chrome.zip"
python3 store/firefox-manifest.py manifest.json > "$tmp/manifest.json"
pack "$PWD/store/HomeShelf-$version-firefox.zip"
# Ladybird: the Firefox package with the files in ladybird/ on top
cp -r ladybird/. "$tmp/"
pack "$PWD/store/HomeShelf-$version-ladybird.zip"
