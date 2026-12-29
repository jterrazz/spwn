#!/bin/bash
set -euo pipefail

root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
bun=$(bun -e 'process.stdout.write(process.execPath)')
export HOME=$root TMPDIR=$root PATH="$root:/usr/bin:/bin" APPLE_TEAM_ID=expected
app="$root/Test App.app"
bin="$app/Contents/Resources/bin"
mkdir -p "$bin" "$app/Contents/MacOS"
touch "$app/Contents/Info.plist" "$app/Contents/MacOS/test" "$bin/spwn" "$bin/spwn-engine" "$bin/spwn-supervise"
cat > "$root/file" <<'SH'
#!/bin/sh
case "$2" in *.plist) echo data ;; *) echo Mach-O ;; esac
SH
cat > "$root/codesign" <<'SH'
#!/bin/bash
path=${!#}
fault=
if [[ "$path" == "$BAD" ]]; then fault=$FAULT; fi
if [[ $1 == --verify ]]; then
    [[ " $* " == *' --strict '* && $fault != strict ]]
    exit
fi
echo "TeamIdentifier=$([[ $fault == team ]] && echo other || echo expected)"
if [[ $fault != runtime ]]; then echo 'CodeDirectory v=20500 flags=0x10000(runtime)'; fi
if [[ $fault != timestamp ]]; then echo 'Timestamp=now'; fi
SH
chmod +x "$root/codesign" "$root/file"
verify() {
    bash .github/release/sign-macos.sh verify "$@"
}
export BAD="$bin/spwn-engine" FAULT=
verify "$app" test
verify "$bin/spwn"
for FAULT in timestamp team runtime strict; do
    if verify "$app" test > "$root/error" 2>&1; then echo "accepted $FAULT"; exit 1; fi
    if [[ $FAULT == strict ]]; then
        grep -q 'invalid signature' "$root/error"
    else
        grep -q "$FAULT" "$root/error"
    fi
done
BAD="$bin/spwn"
if verify "$BAD" > "$root/error" 2>&1; then echo 'accepted invalid exported CLI'; exit 1; fi
FAULT=
touch "$app/Contents/unexpected"
if verify "$app" test > "$root/error" 2>&1; then echo 'accepted unexpected code'; exit 1; fi

grep -q 'unexpected nested code' "$root/error"
mkdir "$root/cache"
# invariant: only a target for another system reads the cache. The native target uses the running executable.
system=darwin
if [[ $(uname -s) == Darwin ]]; then system=linux; fi
printf 'BUN_BE_BUN BUN_OPTIONS BUN_INSPECT' > "$root/cache/bun-$system-aarch64-v$("$bun" --version)"
if BUN_INSTALL_CACHE_DIR="$root/cache" "$bun" specs/shipped/__setup__/strike.ts "bun-$system-arm64" "$root/out" 2> "$root/error"; then
    echo 'accepted an altered runtime'
    exit 1
fi
grep -q 'SHA-256' "$root/error"
test ! -e "$root/out"

cat > "$root/bun" <<'SH'
#!/bin/bash
if [[ -n ${APPLE_CERTIFICATE+x}${APPLE_CERTIFICATE_PASSWORD+x}${APPLE_SIGNING_IDENTITY+x} ]]; then
    echo 'desktop build inherited Tauri signing inputs' >&2
    exit 1
fi
[[ $SPWN_SIGNING_IDENTITY == expected ]] || exit 1
exit 42
SH
chmod +x "$root/bun"
probe=0
RUNNER_TEMP="$root" GITHUB_REF=refs/heads/main SIGNED=true \
    APPLE_CERTIFICATE='' APPLE_CERTIFICATE_PASSWORD='' APPLE_SIGNING_IDENTITY=expected \
    bash .github/release/desktop.sh || probe=$?
test "$probe" = 42
