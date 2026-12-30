#!/usr/bin/env bash
# value: notes.sh <tag> [changelog] writes the page of a release, from its section of the changelog. A prerelease with no section
# of its own takes the lines not released yet.

set -euo pipefail

fail() {
    printf '::error::%s\n' "$*" >&2
    exit 1
}

tag=${1:-}
changelog=${2:-CHANGELOG.md}
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]] || fail "not a release tag: '$tag'"
version=${tag#v}
home=https://github.com/jterrazz/spwn
raw=https://raw.githubusercontent.com/jterrazz/spwn/$tag

# invariant: a heading of the second level alone opens or ends a section, and none inside a block of code
section() {
    awk -v name="$1" '
        /^[[:space:]]*```/ { code = !code }
        !code && /^## / { inside = ($2 == name); next }
        inside { print }
    ' "$changelog"
}

said() { grep -q '[^[:space:]]' <<< "$1"; }

notes=$(section "$version")
waiting=$(section Unreleased)
if [[ $version == *-* ]]; then
    said "$notes" || notes=$waiting
elif said "$waiting"; then
    fail "lines still wait under Unreleased in $changelog: move them under $version"
fi
said "$notes" || fail "$changelog says nothing of $version"

# value: a page of a release stands outside the tree, so each link of the changelog is written whole, at the tag
sed -E \
    -e 's/^###/##/' \
    -e "s#(!\[[^]]*\]\()docs/#\1$raw/docs/#g" \
    -e "s#(\]\()docs/#\1$home/blob/$tag/docs/#g" \
    <<< "$notes" | sed '/./,$!d'

cat << END

## Install

On a Mac with Apple silicon and macOS 26 or later:

\`\`\`sh
curl -fsSLO $raw/scripts/install/install.sh
sh install.sh
\`\`\`

Already have Spwn? [Update it]($home/blob/$tag/docs/guides/update.md) in five minutes. Your machines stay.

[Known limits]($home/blob/$tag/docs/concepts/limits.md) · [Every version]($home/blob/$tag/CHANGELOG.md) · [Manual]($home/blob/$tag/docs/README.md)
END
