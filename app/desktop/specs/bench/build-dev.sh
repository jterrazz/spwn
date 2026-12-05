#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
root="$(cd ../.. && pwd)"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/.artifacts/desktop/target}"
trap 'rm -rf native/gen' EXIT

name="Spwn Next Dev"
identifier="com.jterrazz.spwn.next.dev"

# invariant: the build of development, which holds the demo and reads the words of its launch, is built under a name
# and an identifier of its own, so it is never taken for Spwn Next, the release a Mac is given (plan amendment 136 (a)).
# It carries the same three programs as the release: the engine, its guard and the command line (QA-FINAL's N1).
(cd "$root" && make -s darwin)
engine="$root/.artifacts/bun/darwin-arm64/engine"
guard="$root/.artifacts/bun/darwin-arm64/spwn-supervise"
cli="$root/.artifacts/bun/darwin-arm64/spwn"

pnpm install --frozen-lockfile
pnpm run build:next
pnpm run tauri build --features dev --config "{\"productName\":\"$name\",\"identifier\":\"$identifier\",\"bundle\":{\"resources\":{\"$engine\":\"bin/spwn-next\",\"$guard\":\"bin/spwn-supervise\",\"$cli\":\"bin/spwn\"}}}"

app="$CARGO_TARGET_DIR/release/bundle/macos/$name.app"
test -x "$app/Contents/Resources/bin/spwn-next"
test -x "$app/Contents/Resources/bin/spwn-supervise"
test -x "$app/Contents/Resources/bin/spwn"

(cd "$root" && make -s sign-app APP="$app")
codesign --verify --deep --strict "$app"
echo "built: $app"
