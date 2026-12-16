#!/bin/bash
set -euo pipefail

dist="$RUNNER_TEMP/assets"
mkdir -p "$dist"
export SPWN_SIGNING_IDENTITY="${APPLE_SIGNING_IDENTITY:-}"
unset APPLE_SIGNING_IDENTITY APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD

if [[ $GITHUB_REF == refs/tags/v* ]]; then
    config=app/desktop/native/tauri.conf.json
    jq --arg version "${GITHUB_REF#refs/tags/v}" '.version = $version' "$config" > "$RUNNER_TEMP/version.json"
    mv "$RUNNER_TEMP/version.json" "$config"
fi

for channel in next release; do
    words=$(bun specs/shipped/__setup__/words.ts "$channel")
    eval "$words"
    env -u APPLE_ID -u APPLE_PASSWORD -u APPLE_TEAM_ID sh "app/desktop/specs/bench/build-$channel.sh"
    app=".artifacts/desktop/target/release/bundle/macos/$SPWN_APP.app"
    cli="$app/Contents/Resources/bin/spwn"
    "$cli" --version
    if [[ $SIGNED == true ]]; then
        for part in "$app" "$cli" "$app/Contents/Resources/bin/spwn-engine" "$app/Contents/Resources/bin/spwn-supervise"; do
            codesign -dv "$part" 2>&1 | grep -Fx "TeamIdentifier=$APPLE_TEAM_ID" >/dev/null
        done
        ditto -c -k --keepParent "$app" "$RUNNER_TEMP/$channel.zip"
        bash .github/release/sign-macos.sh notarize "$RUNNER_TEMP/$channel.zip"
        bash .github/release/sign-macos.sh staple "$app"
    fi
    sh .github/release/pack.sh "$app" "$dist" "$SPWN_LEAF"
done
cp "$cli" "$dist/spwn-darwin-arm64"
ditto -c -k --keepParent "$app" "$dist/Spwn_darwin_arm64.zip"
