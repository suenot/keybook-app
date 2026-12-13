#!/usr/bin/env bash
# Builds the keybook CLI (also the MCP server) from keybook-core and stages it as a Tauri sidecar.
# TARGET=<triple> overrides the host (used by CI).
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/target.sh
CORE="${KEYBOOK_CORE:-../../backend/keybook-core}"
cargo build --release --target "$TRIPLE" --manifest-path "$CORE/Cargo.toml"
mkdir -p src-tauri/binaries
cp "$CORE/target/$TRIPLE/release/keybook" "src-tauri/binaries/keybook-$TRIPLE"
echo "keybook -> binaries/keybook-$TRIPLE"
