#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
root="$(cd ../.. && pwd)"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/.artifacts/desktop/target}"
trap 'rm -rf native/gen' EXIT

name="Spwn Next Release"
identifier="com.jterrazz.spwn.next.release"

# invariant: the engine the app carries is the TypeScript engine `make darwin` builds, checks and signs, with the guard
# of its root steps beside it under the name its kernel resolves from the engine's own folder.
(cd "$root" && make -s darwin)
engine="$root/.artifacts/bun/darwin-arm64/engine"
guard="$root/.artifacts/bun/darwin-arm64/spwn-supervise"

pnpm install --frozen-lockfile
pnpm run build
pnpm run tauri build --config "{\"productName\":\"$name\",\"identifier\":\"$identifier\",\"bundle\":{\"resources\":{\"$engine\":\"bin/spwn-next\",\"$guard\":\"bin/spwn-supervise\"}}}"

app="$CARGO_TARGET_DIR/release/bundle/macos/$name.app"
test -x "$app/Contents/Resources/bin/spwn-next"
test -x "$app/Contents/Resources/bin/spwn-supervise"

# invariant: the application is signed whole by the identity the engine inside it is signed by, as the dev build is,
# and every part of it read back for its TeamIdentifier (plan amendment 128 (b)).
(cd "$root" && make -s sign-app APP="$app")
codesign --verify --deep --strict "$app"
echo "built: $app"
