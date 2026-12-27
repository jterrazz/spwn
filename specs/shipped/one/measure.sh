#!/bin/bash
# invariant: plain figures of an experiment, on any Linux host, held to no budget: `make weight` alone weighs what
# ships, on a marked guest. Three programs (the engine, the command line, the two in one) are built four ways from one
# tree, with the flags `make` builds with; then the size of each, the least and the median time of 41 runs of a command, and the resident
# memory of an engine at rest in a home of its own. Every process started here is ended here.
set -eu
cd "$(dirname "$0")/../../.."
[ "$(uname -s)-$(uname -m)" = Linux-aarch64 ] || { echo "refused: the figures are read on Linux on arm64" >&2; exit 2; }
out=.artifacts/one
rm -rf "$out" && mkdir -p "$out"
bun specs/shipped/__setup__/strike.ts bun-linux-arm64 "$out/runtime"
guests=$(ls .artifacts/guest-programs/*.program.zst .artifacts/guest-programs/*.sha256 2> /dev/null || true)

built() {
    local name=$1 entry=$2
    shift 2
    if bun build --compile --no-compile-autoload-bunfig --no-compile-autoload-dotenv --no-compile-autoload-tsconfig \
        --no-compile-autoload-package-json --define 'SPWN_CHANNEL="next"' --define 'SPWN_BUILD="0000000000 2026-12-22"' \
        --compile-executable-path="$out/runtime" --target=bun-linux-arm64 --outfile="$out/$name" "${ways[@]}" "$entry" "$@" > "$out/$name.log" 2>&1; then
        echo "$name bytes $(stat -c %s "$out/$name")"
    else
        echo "$name not built: $(grep -im1 error "$out/$name.log")"
    fi
}

timed() {
    local program=$1 home
    shift
    home=$(mktemp -d /tmp/s.XXXXXX)
    for _ in $(seq 41); do
        local began=${EPOCHREALTIME/./}
        HOME=$home "$program" "$@" > /dev/null 2>&1 < /dev/null || true
        echo $((${EPOCHREALTIME/./} - began))
    done | sort -n | sed -n '1p;21p' | tr '\n' ' '
    rm -rf "$home"
}

rested() {
    local home pid
    home=$(mktemp -d /tmp/s.XXXXXX)
    mkfifo "$home/open"
    (cd "$home" && HOME=$home exec "$1" internal engine) < "$home/open" > "$home/said" 2>&1 &
    pid=$!
    exec 9> "$home/open"
    sleep 8
    grep -E 'VmHWM|VmRSS' "/proc/$pid/status" | tr -s '\t ' ' ' | tr '\n' ' ' || head -2 "$home/said"
    echo
    exec 9>&-
    kill "$pid" 2> /dev/null || true
    wait "$pid" 2> /dev/null || true
    rm -rf "$home"
}

echo "runtime bytes $(stat -c %s "$out/runtime")"
for way in "plain" "minified --minify" "bytecode --bytecode --format=esm" "both --minify --bytecode --format=esm"; do
    read -ra ways <<< "$way"
    kind=${ways[0]}
    ways=("${ways[@]:1}")
    # shellcheck disable=SC2086
    built "engine-$kind" apps/engine/engine.bin.ts $guests
    built "spwn-$kind" apps/cli/spwn.bin.ts
    # shellcheck disable=SC2086
    built "one-$kind" specs/shipped/one/__setup__/one.bin.ts $guests
    for name in "spwn-$kind" "one-$kind"; do
        [ -x "$out/$name" ] || continue
        echo "$name --version us $(timed "$PWD/$out/$name" --version), status us $(timed "$PWD/$out/$name" status)"
    done
    for name in "engine-$kind" "one-$kind"; do
        [ -x "$out/$name" ] || continue
        echo "$name at rest $(rested "$PWD/$out/$name")"
    done
done
