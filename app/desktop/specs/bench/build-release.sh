#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
root="$(cd ../.. && pwd)"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/.artifacts/desktop/target}"
trap 'rm -rf native/gen' EXIT

name="Spwn Next Release"
identifier="com.jterrazz.spwn.next.release"

pnpm install --frozen-lockfile
pnpm run build
pnpm run tauri build --config "{\"productName\":\"$name\",\"identifier\":\"$identifier\"}"

app="$CARGO_TARGET_DIR/release/bundle/macos/$name.app"
codesign --verify --deep --strict "$app"
echo "built: $app"
