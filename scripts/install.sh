#!/usr/bin/env bash
# Copies the freshly built KeyBook.app into /Applications (quits a running copy first).
set -euo pipefail
SRC="$(dirname "$0")/../src-tauri/target/release/bundle/macos/KeyBook.app"
DEST="/Applications/KeyBook.app"
[ -d "$SRC" ] || { echo "no build at $SRC" >&2; exit 1; }
osascript -e 'tell application "KeyBook" to quit' >/dev/null 2>&1 || true
pkill -x keybook-app >/dev/null 2>&1 || true
sleep 1
rm -rf "$DEST"
ditto "$SRC" "$DEST"
echo "installed $DEST ($(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$DEST/Contents/Info.plist"))"
