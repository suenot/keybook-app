#!/usr/bin/env bash
# Downloads the pinned fnox release as the Tauri sidecar (binaries/fnox-<target-triple>).
set -euo pipefail
FNOX_VERSION="1.52.0"
cd "$(dirname "$0")/../src-tauri/binaries"
TRIPLE="aarch64-apple-darwin"
[ "$(uname -m)" = "x86_64" ] && TRIPLE="x86_64-apple-darwin"
OUT="fnox-$TRIPLE"
if [ -x "$OUT" ] && ./"$OUT" --version 2>/dev/null | grep -q "$FNOX_VERSION"; then exit 0; fi
TMP="$(mktemp -d)"
curl -fsSL -o "$TMP/fnox.tgz" "https://github.com/jdx/fnox/releases/download/v$FNOX_VERSION/fnox-$TRIPLE.tar.gz"
tar -xzf "$TMP/fnox.tgz" -C "$TMP"
mv "$TMP/fnox" "$OUT"
chmod +x "$OUT"
rm -rf "$TMP"
echo "fnox $FNOX_VERSION -> binaries/$OUT"
