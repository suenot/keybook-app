#!/usr/bin/env bash
# Builds the keybook CLI (also the MCP server) from keybook-core and stages it as a Tauri sidecar.
set -euo pipefail
cd "$(dirname "$0")/.."
CORE="../../backend/keybook-core"
TRIPLE="aarch64-apple-darwin"
[ "$(uname -m)" = "x86_64" ] && TRIPLE="x86_64-apple-darwin"
cargo build --release --manifest-path "$CORE/Cargo.toml"
mkdir -p src-tauri/binaries
cp "$CORE/target/release/keybook" "src-tauri/binaries/keybook-$TRIPLE"
echo "keybook -> binaries/keybook-$TRIPLE"
