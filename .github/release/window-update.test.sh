#!/bin/bash
# invariant: plays the program that reads an update's signature, `window-update.sh`, as it stands, with Tauri's own signer and
# the rsign of `verifier.sh`. Its keys are made here and go with the folder: none is stored.
set -euo pipefail

root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
chmod 700 "$root"
export PATH="${RUNNER_TEMP:?}/rsign/bin:$PATH"
export RUNNER_TEMP=$root/scratch
command -v rsign >/dev/null || { echo 'rsign is missing: run verifier.sh first'; exit 1; }
unset TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PATH TAURI_SIGNING_PRIVATE_KEY_PASSWORD
mkdir -p "$root/scratch" "$root/release"

# value: Linux has no plutil; on a Mac its own is read.
if ! command -v plutil >/dev/null; then
    mkdir "$root/bin"
    cat > "$root/bin/plutil" <<'SH'
#!/bin/bash
[[ "$1 $2 $3" == '-extract CFBundleShortVersionString raw' ]] || exit 1
sed -n 's:.*<key>CFBundleShortVersionString</key><string>\(.*\)</string>.*:\1:p' "$4" | grep .
SH
    chmod +x "$root/bin/plutil"
    PATH=$root/bin:$PATH
fi

tauri() { (cd apps/desktop && pnpm exec tauri signer "$@" </dev/null >/dev/null 2>&1); }
key() { tauri generate --ci --password '' --write-keys "$root/$1.key"; }
key ours
key other

cp .github/release/window-update.sh "$root/release/"
jq --rawfile key "$root/ours.key.pub" '.plugins.updater.pubkey = ($key | rtrimstr("\n"))' \
    .github/release/updater.json > "$root/release/updater.json"

update() { bash "$root/release/window-update.sh" "$@"; }
signed() {
    TAURI_SIGNING_PRIVATE_KEY=$(cat "$root/$1.key") TAURI_SIGNING_PRIVATE_KEY_PASSWORD='' update sign "$2"
}
app() {
    mkdir -p "$root/$1/app/Spwn.app/Contents" "$root/$1/dist"
    printf '<plist version="1.0"><dict><key>CFBundleShortVersionString</key><string>%s</string></dict></plist>\n' \
        "$2" > "$root/$1/app/Spwn.app/Contents/Info.plist"
    tar -czf "$root/$1/dist/Spwn.app.tar.gz" -C "$root/$1/app" Spwn.app
}
# value: a copy of the good update, for one case to spoil.
spoiled() {
    rm -rf "$root/case"
    cp -R "$root/new/dist" "$root/case"
}
refused() {
    local name=$1 why=$2
    shift 2
    if update "$@" > "$root/said" 2>&1; then
        echo "accepted $name"
        exit 1
    fi
    grep -qF -- "$why" "$root/said" || { echo "refused $name for another reason:"; cat "$root/said"; exit 1; }
    echo "refused $name"
}
# value: rewrites the signature a `.sig` holds in base64, through one sed expression that must change it.
resigned() {
    base64 --decode < "$1" > "$root/plain"
    sed "$2" "$root/plain" > "$root/changed"
    if cmp -s "$root/plain" "$root/changed"; then echo 'the signature was left as it was'; exit 1; fi
    base64 < "$root/changed" | tr -d '\n' > "$1"
}

echo 'Given - two disposable app versions and the public key for the current channel'
app old 1.0.0
app new 1.1.0
signed ours "$root/old/dist/Spwn.app.tar.gz" >/dev/null
signed ours "$root/new/dist/Spwn.app.tar.gz" >/dev/null

archive=$root/case/Spwn.app.tar.gz
window=$root/new/app/Spwn.app
unproved='does not verify against plugins.updater.pubkey'

echo 'When - the current archive is verified and its update manifest is generated'
spoiled
update verify "$archive"
update manifest "$window" "$root/case"

echo 'Then - the version and signature belong to that archive and platform'
jq -e --rawfile signature "$archive.sig" \
    '.version == "1.1.0" and .platforms["darwin-aarch64-window"].signature == $signature' \
    "$root/case/latest.json" >/dev/null

echo 'Given - a change to the archive after signing'
spoiled
printf 'x' >> "$archive"

echo 'Then - the verifier refuses the changed content'
refused 'a changed file' "$unproved" verify "$archive"

echo 'Given - a change to the recorded signature alone'
spoiled
resigned "$archive.sig" '2{s/^\(.\{40\}\)A/\1B/;t
s/^\(.\{40\}\)./\1A/;}'

echo 'Then - verification fails for that signature'
refused 'a changed signature' "$unproved" verify "$archive"

echo 'Given - the version in the signed record has changed'
spoiled
resigned "$archive.sig" '3s/version:1\.1\.0/version:1.2.0/'

echo 'Then - the changed record is refused'
refused 'a signature whose version was changed' "$unproved" verify "$archive"

echo 'Given - a different signing identity'
spoiled

echo 'Then - the channel refuses the result at signing and verification'
if signed other "$archive" > "$root/said" 2>&1; then echo 'signed with another key'; exit 1; fi
test -s "$archive.sig"
refused 'another key' "$unproved" verify "$archive"

echo 'Given - the complete update for an older app'
spoiled
cp "$root/old/dist/"* "$root/case/"

echo 'Then - the current app cannot advertise it as its own'
refused 'an older version offered again' "holds another version than $window's 1.1.0" manifest "$window" "$root/case"

echo 'Given - the new archive beside the old signature'
spoiled
cp "$root/old/dist/Spwn.app.tar.gz.sig" "$archive.sig"

echo 'Then - the old signature cannot validate the new archive'
refused 'the signature of an older version' "$unproved" verify "$archive"

echo 'Given - a new archive signed for the earlier app version'
spoiled
TAURI_SIGNING_PRIVATE_KEY=$(cat "$root/ours.key") TAURI_SIGNING_PRIVATE_KEY_PASSWORD='' \
    tauri sign --app-version 1.0.0 "$archive"

echo 'Then - the diagnostic names the required version'
refused 'a signature made for another version' 'is not bound to version 1.1.0' verify "$archive"

echo 'Given - a missing signature file'
spoiled
rm "$archive.sig"

echo 'Then - both verification and manifest creation report the missing file'
refused 'no signature' 'Spwn.app.tar.gz.sig does not exist' verify "$archive"
refused 'no signature, at the manifest' 'Spwn.app.tar.gz.sig does not exist' manifest "$window" "$root/case"

echo 'Given - an empty signature file'
spoiled
: > "$archive.sig"

echo 'Then - the verifier distinguishes an invalid signature from a missing file'
refused 'an empty signature' "$unproved" verify "$archive"
