#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
root="$(cd ../.. && pwd)"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/.artifacts/desktop/target}"
trap 'rm -rf native/gen' EXIT

# invariant: the engine the app carries is the TypeScript engine `make darwin` builds, checks and signs, with the guard
# of its root steps beside it under the name its kernel resolves from the engine's own folder.
(cd "$root" && make -s darwin)
engine="$root/.artifacts/bun/darwin-arm64/engine"
guard="$root/.artifacts/bun/darwin-arm64/spwn-supervise"

# invariant: Spwn Next is the app installed on a Mac, so it is a release: the page `pnpm run build` writes, whose entry
# hands the desktop no demo, and the process without its `dev` feature, which reads no word; it draws the engine it
# carries and nothing else (the owner's first try, plan amendment 136 (a)). `build-dev.sh` builds the demo apart.
pnpm install --frozen-lockfile
pnpm run build
pnpm run tauri build --config "{\"bundle\":{\"resources\":{\"$engine\":\"bin/spwn-next\",\"$guard\":\"bin/spwn-supervise\"}}}"

app="$CARGO_TARGET_DIR/release/bundle/macos/Spwn Next.app"
test -x "$app/Contents/Resources/bin/spwn-next"
test -x "$app/Contents/Resources/bin/spwn-supervise"

# invariant: the application is signed whole by the identity the engine inside it is signed by, never left ad hoc
# around a signed engine (plan amendment 125).
(cd "$root" && make -s sign-app APP="$app")
codesign --verify --deep --strict "$app"
codesign -dvv "$app" 2>&1 | grep -E '^(Identifier|Authority|TeamIdentifier|Signature)='
echo "built: $app"
