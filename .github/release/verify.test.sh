#!/bin/bash
set -euo pipefail

echo 'Given - a complete app and exported CLI, with deterministic reports from the platform tools'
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

echo 'Then - both intact deliverables pass'
verify "$app" test
verify "$bin/spwn"

echo 'Given - a single fault in the bundled engine'
for FAULT in timestamp team runtime strict; do
    case "$FAULT" in
        timestamp) reason='missing secure timestamp' ;;
        team) reason='wrong team' ;;
        runtime) reason='missing hardened runtime' ;;
        strict) reason='invalid signature' ;;
    esac

    echo "Then - the report names the bundled engine and says $reason"
    if verify "$app" test > "$root/error" 2>&1; then echo "accepted $FAULT"; exit 1; fi
    grep -Fxq "::error::$reason on $BAD" "$root/error"
done

echo 'Given - the exported CLI fails strict verification'
BAD="$bin/spwn"
FAULT=strict

echo 'Then - the refusal identifies the CLI itself'
if verify "$BAD" > "$root/error" 2>&1; then echo 'accepted invalid exported CLI'; exit 1; fi
grep -Fxq "::error::invalid signature on $BAD" "$root/error"

echo 'Given - an extra executable in an otherwise valid bundle'
FAULT=
touch "$app/Contents/unexpected"

echo 'Then - the offending path appears in the report'
if verify "$app" test > "$root/error" 2>&1; then echo 'accepted unexpected code'; exit 1; fi
grep -Fxq "::error::unexpected nested code $app/Contents/unexpected" "$root/error"

echo 'Given - a changed cache entry for a target other than the running system'
mkdir "$root/cache"
system=darwin
if [[ $(uname -s) == Darwin ]]; then system=linux; fi
printf 'BUN_BE_BUN BUN_OPTIONS BUN_INSPECT' > "$root/cache/bun-$system-aarch64-v$("$bun" --version)"

echo 'Then - the runtime check names the checksum mismatch and writes no output'
if BUN_INSTALL_CACHE_DIR="$root/cache" "$bun" specs/shipped/__setup__/strike.ts "bun-$system-arm64" "$root/out" 2> "$root/error"; then
    echo 'accepted an altered runtime'
    exit 1
fi
grep -q 'SHA-256' "$root/error"
test ! -e "$root/out"

echo 'Given - a build probe that reports success with a distinctive exit only for the expected environment'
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

echo 'When - the desktop script hands off the build'
probe=0
RUNNER_TEMP="$root" GITHUB_REF=refs/heads/main SIGNED=true \
    APPLE_CERTIFICATE='' APPLE_CERTIFICATE_PASSWORD='' APPLE_SIGNING_IDENTITY=expected \
    bash .github/release/desktop.sh || probe=$?

echo 'Then - only the expected signing identity reaches the probe'
test "$probe" = 42
