#!/usr/bin/env bash

set -euo pipefail

secrets=(APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD APPLE_SIGNING_IDENTITY APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID TAURI_SIGNING_PRIVATE_KEY)

usage() { exit 2; }

fail() {
    printf '::error::%s\n' "$*" >&2
    exit 1
}

publish() {
    local file=$1 name=$2 value=$3
    if [ -n "${!file:-}" ]; then
        printf '%s=%s\n' "$name" "$value" >> "${!file}"
    else
        printf '%s %s=%s\n' "$file" "$name" "$value"
    fi
}

adhoc() {
    [ "${APPLE_SIGNING_IDENTITY:-}" = - ]
}

trusted() {
    case "${GITHUB_REF:-}" in refs/heads/main | refs/tags/v*) return 0 ;; *) return 1 ;; esac
}

require() {
    local missing=() name
    for name in "${secrets[@]}"; do
        [ -n "${!name:-}" ] || missing+=("$name")
    done
    if [ ${#missing[@]} -eq 0 ]; then
        echo "signing: every secret is set, so this run signs and notarizes the macOS artefacts"
        publish GITHUB_OUTPUT signed true
        return
    fi
    if trusted; then
        fail "${GITHUB_REF} reads the signing secrets from Infisical, and these are not set: ${missing[*]} (docs/guides/release.md, \"Signing and notarization\")"
    fi
    if [ ${#missing[@]} -lt ${#secrets[@]} ]; then
        fail "the signing secrets are set in part, and these are missing: ${missing[*]}"
    fi
    echo "::notice::no signing secret is set: ${GITHUB_REF:-this run} is neither main nor a v* tag, reads nothing from Infisical, and builds the macOS artefacts unsigned"
    publish GITHUB_OUTPUT signed false
}

keychain() {
    local name
    for name in APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD APPLE_SIGNING_IDENTITY APPLE_TEAM_ID; do
        [ -n "${!name:-}" ] || fail "keychain: $name is not set"
    done
    adhoc && fail "keychain: APPLE_SIGNING_IDENTITY is -, which signs ad hoc and needs no keychain"
    local dir chain password
    dir=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/signing.XXXXXX")
    chmod 700 "$dir"
    chain="$dir/signing.keychain-db"
    password=$(openssl rand -hex 24)
    echo "::add-mask::$password"
    publish GITHUB_ENV MACOS_SIGN_DIR "$dir"
    publish GITHUB_ENV MACOS_SIGN_KEYCHAIN "$chain"

    (umask 077 && printf '%s' "$APPLE_CERTIFICATE" | base64 --decode > "$dir/certificate.p12") ||
        fail "keychain: APPLE_CERTIFICATE is not base64"
    security create-keychain -p "$password" "$chain"
    security set-keychain-settings -lut 21600 "$chain"
    security unlock-keychain -p "$password" "$chain"
    security import "$dir/certificate.p12" -k "$chain" -f pkcs12 -P "$APPLE_CERTIFICATE_PASSWORD" -T /usr/bin/codesign >/dev/null ||
        fail "keychain: APPLE_CERTIFICATE does not open with APPLE_CERTIFICATE_PASSWORD"
    rm -f "$dir/certificate.p12"
    security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$chain" >/dev/null
    local chains=()
    while IFS= read -r name; do
        name=${name#"${name%%[![:space:]]*}"}
        chains+=("${name//\"/}")
    done < <(security list-keychains -d user)
    security list-keychains -d user -s "$chain" "${chains[@]}"

    team_of_identity "$(security find-identity -v -p codesigning "$chain")"
    echo "keychain: the Developer ID Application identity APPLE_SIGNING_IDENTITY names is imported, of team APPLE_TEAM_ID"
}

team_of_identity() {
    local listing=$1 line hash name found=
    while IFS= read -r line; do
        [[ $line =~ ^[[:space:]]*[0-9]+\)[[:space:]]+([0-9A-F]{40})[[:space:]]+\"(.*)\"$ ]] || continue
        hash=${BASH_REMATCH[1]}
        name=${BASH_REMATCH[2]}
        if [ "$APPLE_SIGNING_IDENTITY" = "$hash" ] || [ "$APPLE_SIGNING_IDENTITY" = "$name" ]; then
            found=$name
            break
        fi
    done <<< "$listing"
    [ -n "$found" ] || fail "keychain: APPLE_CERTIFICATE holds no valid codesigning identity APPLE_SIGNING_IDENTITY names, with its private key"
    [[ $found == "Developer ID Application: "* ]] || fail "keychain: APPLE_SIGNING_IDENTITY is not a Developer ID Application identity"
    [[ $found == *" ($APPLE_TEAM_ID)" ]] || fail "keychain: APPLE_SIGNING_IDENTITY belongs to another team than APPLE_TEAM_ID"
}

notarize() {
    [ $# -gt 0 ] || usage
    local file
    local name
    for name in APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID; do
        [ -n "${!name:-}" ] || fail "notarize: $name is not set"
    done
    local answer id status
    for file in "$@"; do
        case "$file" in *.zip | *.dmg | *.pkg) ;; *) fail "notarize: $file is not a .zip, .dmg or .pkg, the only shapes the notary service takes" ;; esac
        answer=$(xcrun notarytool submit "$file" --apple-id "$APPLE_ID" --password "$APPLE_PASSWORD" --team-id "$APPLE_TEAM_ID" --wait --timeout 30m --output-format json) ||
            fail "notarize: notarytool could not submit $file: $answer"
        id=$(plutil -extract id raw -o - - <<< "$answer")
        status=$(plutil -extract status raw -o - - <<< "$answer")
        if [ "$status" != Accepted ]; then
            xcrun notarytool log "$id" --apple-id "$APPLE_ID" --password "$APPLE_PASSWORD" --team-id "$APPLE_TEAM_ID" >&2 || true
            fail "notarize: Apple answered $status for $file (submission $id)"
        fi
        echo "notarize: $file accepted (submission $id)"
    done
}

staple() {
    [ $# -gt 0 ] || usage
    local path
    for path in "$@"; do
        xcrun stapler staple "$path"
        xcrun stapler validate "$path"
        case "$path" in
            *.app) spctl --assess --type execute --verbose=2 "$path" ;;
            *.dmg) spctl --assess --type open --context context:primary-signature --verbose=2 "$path" ;;
        esac
        echo "staple: $path stapled, and Gatekeeper accepts it"
    done
}

cleanup() {
    if [ -n "${MACOS_SIGN_KEYCHAIN:-}" ] && [ -e "$MACOS_SIGN_KEYCHAIN" ]; then
        security delete-keychain "$MACOS_SIGN_KEYCHAIN"
    fi
    if [ -n "${MACOS_SIGN_DIR:-}" ]; then
        rm -rf "$MACOS_SIGN_DIR"
    fi
    echo "cleanup: the keychain and the files of this run are deleted"
}

[ $# -gt 0 ] || usage
step=$1
shift
case "$step" in
    require | keychain | notarize | staple | cleanup) "$step" "$@" ;;
    *) usage ;;
esac
