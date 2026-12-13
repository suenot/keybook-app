# Sourced by the build scripts: sets TRIPLE (Rust target triple) from $TARGET or the host.
if [ -n "${TARGET:-}" ]; then
  TRIPLE="$TARGET"
else
  case "$(uname -s)-$(uname -m)" in
    Darwin-arm64)   TRIPLE="aarch64-apple-darwin" ;;
    Darwin-x86_64)  TRIPLE="x86_64-apple-darwin" ;;
    Linux-x86_64)   TRIPLE="x86_64-unknown-linux-gnu" ;;
    Linux-aarch64)  TRIPLE="aarch64-unknown-linux-gnu" ;;
    *) echo "unsupported platform $(uname -s)-$(uname -m)" >&2; exit 1 ;;
  esac
fi
