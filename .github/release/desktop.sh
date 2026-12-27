#!/bin/bash
set -euo pipefail

dist="$RUNNER_TEMP/assets"
mkdir -p "$dist"
export SPWN_SIGNING_IDENTITY="${APPLE_SIGNING_IDENTITY:-}"
unset APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD APPLE_SIGNING_IDENTITY
if [[ $SIGNED == true ]]; then test -n "$SPWN_SIGNING_IDENTITY"; fi

if [[ $GITHUB_REF == refs/tags/v* ]]; then
    config=apps/desktop/native/tauri.conf.json
    jq --arg version "${GITHUB_REF#refs/tags/v}" '.version = $version' "$config" > "$RUNNER_TEMP/version.json"
    mv "$RUNNER_TEMP/version.json" "$config"
fi

for channel in next release; do
    words=$(bun specs/shipped/__setup__/words.ts "$channel")
    eval "$words"
    sh "apps/desktop/specs/bench/build-$channel.sh"
    app="$RUNNER_TEMP/$SPWN_APP.app"
    ditto ".artifacts/desktop/target/release/bundle/macos/$SPWN_APP.app" "$app"
    cli="$app/Contents/Resources/bin/spwn"
    if [[ $SIGNED == true ]]; then
        bash .github/release/sign-macos.sh verify "$app" "$SPWN_LEAF"
    fi
    expected=dev
    if [[ $GITHUB_REF == refs/tags/v* ]]; then
        expected=$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")
        test "$expected" = "${GITHUB_REF#refs/tags/v}"
    fi
    actual=$("$cli" --version --json | jq -er '.data.version')
    if [[ $actual != "$expected" ]]; then
        echo "$SPWN_APP CLI reports $actual, expected $expected" >&2
        exit 1
    fi
    "$cli" --version
done
cp "$cli" "$dist/spwn-darwin-arm64"
if [[ $SIGNED == true ]]; then
    bash .github/release/sign-macos.sh verify "$dist/spwn-darwin-arm64"
fi
