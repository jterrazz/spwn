#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
root="$(cd ../.. && pwd)"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/.artifacts/desktop/target}"
trap 'rm -rf native/gen' EXIT

# invariant: the engine the app carries is the TypeScript engine `make darwin` builds, checks and signs, with the guard
# of its root steps beside it under the name its kernel resolves from the engine's own folder, and the command line
# `make darwin` builds and signs by the same identity, `bin/spwn`, the program the window's terminal and command run
# (QA-FINAL's N1). Before anything is built, the memory of this build must head the ledger of releases, so no release
# ships a moved memory with no step to bring the last release's forward (`make memory-released`, MEM-MIGRATE).
(cd "$root" && make -s memory-released)
(cd "$root" && make -s darwin)
engine="$root/.artifacts/bun/darwin-arm64/engine"
guard="$root/.artifacts/bun/darwin-arm64/spwn-supervise"
cli="$root/.artifacts/bun/darwin-arm64/spwn"

# invariant: Spwn Next is the app installed on a Mac, so it is a release: the page `pnpm run build` writes, whose entry
# hands the desktop no demo, and the process without its `dev` feature, which reads no word; it draws the engine it
# carries and nothing else (the owner's first try, plan amendment 136 (a)). `build-dev.sh` builds the demo apart.
pnpm install --frozen-lockfile
pnpm run build
pnpm run tauri build --config "{\"bundle\":{\"resources\":{\"$engine\":\"bin/spwn-next\",\"$guard\":\"bin/spwn-supervise\",\"$cli\":\"bin/spwn\"}}}"

app="$CARGO_TARGET_DIR/release/bundle/macos/Spwn Next.app"
test -x "$app/Contents/Resources/bin/spwn-next"
test -x "$app/Contents/Resources/bin/spwn-supervise"
test -x "$app/Contents/Resources/bin/spwn"

# invariant: the application is signed whole by the identity the engine inside it is signed by, never left ad hoc
# around a signed engine (plan amendment 125).
(cd "$root" && make -s sign-app APP="$app")
codesign --verify --deep --strict "$app"
for part in "$app" "$app/Contents/Resources/bin/spwn-next" "$app/Contents/Resources/bin/spwn-supervise" "$app/Contents/Resources/bin/spwn"; do
    echo "$part"
    codesign -dvv "$part" 2>&1 | grep -E '^(Identifier|Authority|TeamIdentifier|Signature)='
done
echo "built: $app"
