#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
root="$(cd ../.. && pwd)"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/.artifacts/desktop/target}"
trap 'rm -rf native/gen' EXIT

name="Spwn Next Release"
identifier="com.jterrazz.spwn.next.release"

engine="$root/.artifacts/desktop/engine/spwn-next"
(cd "$root" && make -s oracle-shared && cd __legacy__/go && GOWORK=off go build -o "$engine" ./app/cli)
sh specs/bench/unproved.sh "$engine"

pnpm install --frozen-lockfile
pnpm run build
pnpm run tauri build --config "{\"productName\":\"$name\",\"identifier\":\"$identifier\",\"bundle\":{\"resources\":{\"$engine\":\"bin/spwn-next\"}}}"

app="$CARGO_TARGET_DIR/release/bundle/macos/$name.app"
test -x "$app/Contents/Resources/bin/spwn-next"
codesign --verify --deep --strict "$app"
echo "built: $app"
