#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
root="$(cd ../.. && pwd)"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/.artifacts/desktop/target}"
trap 'rm -rf native/gen' EXIT

# invariant: the build of development is the channel `next` with the `dev` feature, which holds the demo and reads the
# words of its launch: built under a name and an identifier of its own, next's with `Dev` and `.dev`, so it is never
# taken for the app a Mac is given (plan amendment 136 (a)); a release never carries `dev` (`native/build.rs`). It
# carries the same three programs as the app: the engine, its guard and the command line (QA-FINAL's N1).
words=$(cd "$root" && bun specs/shipped/__setup__/words.ts next)
eval "$words"
name="$SPWN_APP Dev"
identifier="$SPWN_ID.dev"
(cd "$root" && make -s darwin CHANNEL=next)
engine="$root/.artifacts/bun/darwin-arm64/engine"
guard="$root/.artifacts/bun/darwin-arm64/spwn-supervise"
cli="$root/.artifacts/bun/darwin-arm64/spwn"

pnpm install --frozen-lockfile
pnpm run build:next
pnpm run tauri build --features dev --config "{\"productName\":\"$name\",\"mainBinaryName\":\"$SPWN_LEAF\",\"identifier\":\"$identifier\",\"bundle\":{\"resources\":{\"$engine\":\"bin/spwn-engine\",\"$guard\":\"bin/spwn-supervise\",\"$cli\":\"bin/spwn\"}}}"

app="$CARGO_TARGET_DIR/release/bundle/macos/$name.app"
test -x "$app/Contents/Resources/bin/spwn-engine"
test -x "$app/Contents/Resources/bin/spwn-supervise"
test -x "$app/Contents/Resources/bin/spwn"

# invariant: macOS shows the Local Network prompt in the name of the build of development, as build-app.sh does for
# each channel's app: the template's sentence, its first word the product's, said by the bundle's name before it is
# signed (plan amendment 191).
sentence=$(plutil -extract NSLocalNetworkUsageDescription raw -o - native/Info.plist)
plutil -replace NSLocalNetworkUsageDescription -string "$name${sentence#Spwn}" "$app/Contents/Info.plist"

(cd "$root" && make -s sign-app APP="$app" CHANNEL=next)
codesign --verify --deep --strict "$app"
echo "built: $app"
