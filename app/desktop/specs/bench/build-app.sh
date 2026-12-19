#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
root="$(cd ../.. && pwd)"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$root/.artifacts/desktop/target}"
trap 'rm -rf native/gen' EXIT

# invariant: an app is built as one channel, `release` or `next`, named by its first word and nothing else: its bundle,
# its program, its folders, its keychain service and its signatures take that channel's words from the table
# (`core/kernel/configuration/channels.ts`), so two apps of two channels stand on one Mac side by side. A word of no
# channel is refused before anything is built.
channel="${1:-}"
words=$(cd "$root" && bun specs/shipped/__setup__/words.ts "$channel")
eval "$words"

# invariant: the engine the app carries is the TypeScript engine `make darwin` builds, checks and signs, with the guard
# of its root steps beside it under the name its kernel resolves from the engine's own folder, and the command line
# `make darwin` builds and signs by the same identity, `bin/spwn`, the program the window's terminal and command run
# (QA-FINAL's N1). Inside the bundle the engine is `bin/spwn-engine`, a name of no channel. Before anything is built,
# the memory of this build must head the ledger of releases, so no release ships a moved memory with no step to bring
# the last release's forward (`make memory-released`, MEM-MIGRATE).
#
# invariant: the engine of a release carries the guests' programs, built here by `make guest-programs`, so the app makes
# a machine: a build that packed none for Linux and macOS stops before anything is bundled (PREVIEW-FIX, the preview of
# 2026-12-06's finding 3).
(cd "$root" && make -s memory-released)
(cd "$root" && make -s guest-programs CHANNEL="$SPWN_CHANNEL")
for system in linux-arm64 darwin-arm64; do
    test -s "$root/.artifacts/guest-programs/$system.program.zst" && test -s "$root/.artifacts/guest-programs/$system.sha256" || {
        echo "refused: no guest's program for $system was packed, so this release could make no machine" >&2
        exit 2
    }
done
(cd "$root" && make -s darwin CHANNEL="$SPWN_CHANNEL")
engine="$root/.artifacts/bun/darwin-arm64/engine"
grep -q 'linux-arm64.program.zst' "$engine" && grep -q 'darwin-arm64.program.zst' "$engine" || {
    echo "refused: the engine built embeds no guest's program" >&2
    exit 2
}
guard="$root/.artifacts/bun/darwin-arm64/spwn-supervise"
cli="$root/.artifacts/bun/darwin-arm64/spwn"

# invariant: the app installed on a Mac is a release build of the window: the page Vite writes for this channel, whose
# entry hands the desktop no demo, and the process without its `dev` feature, which reads no word; it draws the engine
# it carries and nothing else (the owner's first try, plan amendment 136 (a)). `build-dev.sh` builds the demo apart.
pnpm install --frozen-lockfile
pnpm run build --mode "$SPWN_CHANNEL"
pnpm run tauri build --config "{\"productName\":\"$SPWN_APP\",\"mainBinaryName\":\"$SPWN_LEAF\",\"identifier\":\"$SPWN_ID\",\"bundle\":{\"resources\":{\"$engine\":\"bin/spwn-engine\",\"$guard\":\"bin/spwn-supervise\",\"$cli\":\"bin/spwn\"}}}"

app="$CARGO_TARGET_DIR/release/bundle/macos/$SPWN_APP.app"
test -x "$app/Contents/MacOS/$SPWN_LEAF"
test -x "$app/Contents/Resources/bin/spwn-engine"
test -x "$app/Contents/Resources/bin/spwn-supervise"
test -x "$app/Contents/Resources/bin/spwn"

# invariant: macOS shows the Local Network prompt in the name of the channel's app: the template's sentence, its first
# word the product's, is said by the app's name in the bundle before it is signed (plan amendment 191).
sentence=$(plutil -extract NSLocalNetworkUsageDescription raw -o - native/Info.plist)
plutil -replace NSLocalNetworkUsageDescription -string "$SPWN_APP${sentence#Spwn}" "$app/Contents/Info.plist"

# invariant: the application is signed whole by the identity the engine inside it is signed by, never left ad hoc
# around a signed engine (plan amendment 125).
(cd "$root" && make -s sign-app APP="$app" CHANNEL="$SPWN_CHANNEL")
codesign --verify --deep --strict "$app"
for part in "$app" "$app/Contents/Resources/bin/spwn-engine" "$app/Contents/Resources/bin/spwn-supervise" "$app/Contents/Resources/bin/spwn"; do
    echo "$part"
    codesign -dvv "$part" 2>&1 | grep -E '^(Identifier|Authority|TeamIdentifier|Signature)='
done
echo "built: $app"
