#!/usr/bin/env bash
# Builds the Chrome Web Store package: store/HomeShelf-<version>.zip
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(python3 -c 'import json; print(json.load(open("manifest.json"))["version"])')
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -r LICENSE manifest.json background.js shared newtab sidepanel panel icons "$tmp/"
out="$PWD/store/HomeShelf-$version.zip"; rm -f "$out"
(cd "$tmp" && zip -qrX "$out" .)
echo "$out"
