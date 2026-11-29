#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
root="$(cd ../.. && pwd)"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/.artifacts/desktop/target}"
trap 'rm -rf native/gen' EXIT

pnpm install --frozen-lockfile
pnpm run build:next
pnpm run tauri build --features dev

app="$CARGO_TARGET_DIR/release/bundle/macos/Spwn Next.app"
codesign --verify --deep --strict "$app"
echo "built: $app"
