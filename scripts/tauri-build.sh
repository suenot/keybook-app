#!/usr/bin/env bash
# Local macOS build. Signs with the "KeyBook Local Signing" certificate when it exists in the login
# Keychain, so the app keeps the same identity across rebuilds and the Keychain does not ask for the
# login password again for the key. Without it the build is ad hoc signed (a new identity every time).
# Create the certificate once: see "Local signing" in the README.
set -euo pipefail
cd "$(dirname "$0")/.."
if security find-identity -p codesigning 2>/dev/null | grep -q "KeyBook Local Signing"; then
  export APPLE_SIGNING_IDENTITY="KeyBook Local Signing"
  echo "signing with KeyBook Local Signing"
fi
bun run tauri build --bundles app "$@"
