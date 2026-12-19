#!/bin/bash
set -euo pipefail

dist="$RUNNER_TEMP/assets"
account=${APPLE_ID:-}
password=${APPLE_PASSWORD:-}
unset APPLE_ID APPLE_PASSWORD
for channel in next release; do
    words=$(bun specs/shipped/__setup__/words.ts "$channel")
    eval "$words"
    app="$RUNNER_TEMP/$SPWN_APP.app"
    if [[ $SIGNED == true ]]; then
        ditto -c -k --keepParent "$app" "$RUNNER_TEMP/$channel.zip"
        APPLE_ID="$account" APPLE_PASSWORD="$password" bash .github/release/sign-macos.sh notarize "$RUNNER_TEMP/$channel.zip"
        bash .github/release/sign-macos.sh staple "$app"
    fi
    sh .github/release/pack.sh "$app" "$dist" "$SPWN_LEAF"
done
ditto -c -k --keepParent "$app" "$dist/Spwn_darwin_arm64.zip"
if [[ $SIGNED == true ]]; then
    bash .github/release/window-update.sh archive "$app" "$dist"
fi
