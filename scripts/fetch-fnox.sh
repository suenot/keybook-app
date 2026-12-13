#!/usr/bin/env bash
# Downloads the pinned fnox release as the Tauri sidecar (binaries/fnox-<target-triple>).
# TARGET=<triple> overrides the host (used by CI).
set -euo pipefail
FNOX_VERSION="1.52.0"
cd "$(dirname "$0")/../src-tauri/binaries" 2>/dev/null || { mkdir -p "$(dirname "$0")/../src-tauri/binaries"; cd "$(dirname "$0")/../src-tauri/binaries"; }
. ../../scripts/target.sh
OUT="fnox-$TRIPLE"
host_ok() { ./"$OUT" --version 2>/dev/null | grep -q "$FNOX_VERSION"; }
if [ -x "$OUT" ] && host_ok; then exit 0; fi
TMP="$(mktemp -d)"
curl -fsSL -o "$TMP/fnox.tgz" "https://github.com/jdx/fnox/releases/download/v$FNOX_VERSION/fnox-$TRIPLE.tar.gz"
tar -xzf "$TMP/fnox.tgz" -C "$TMP"
mv "$TMP/fnox" "$OUT"
chmod +x "$OUT"
rm -rf "$TMP"
# a cross-built target cannot run on the build host: only check when the triple matches the host
if host_ok; then echo "fnox $FNOX_VERSION -> binaries/$OUT"; else echo "fnox -> binaries/$OUT (not runnable on this host, not verified)"; fi
