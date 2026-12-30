#!/bin/bash
set -euo pipefail

root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
log=$root/CHANGELOG.md
page() { bash .github/release/notes.sh "$1" "$log" > "$root/page" 2> "$root/error"; }
refused() {
    if page "$1"; then echo "accepted $1: $2"; exit 1; fi
    grep -q "$2" "$root/error" || { echo "$1 refused for another reason:"; cat "$root/error"; exit 1; }
    if [[ -s $root/page ]]; then echo "$1 was refused, and still wrote a page"; exit 1; fi
}
holds() { grep -qF -- "$1" "$root/page" || { echo "the page lacks: $1"; cat "$root/page"; exit 1; }; }
lacks() { if grep -qF -- "$1" "$root/page"; then echo "the page holds: $1"; exit 1; fi; }

cat > "$log" << 'END'
# Changelog

## Unreleased

## 1.2.3 (2027-01-31)

One sentence.

![A window](docs/_assets/a.webp)

### Highlights

- **New.** See [the guide](docs/guides/update.md) or [a site](https://example.com/docs/x).

```md
## not a section
```

## 1.2.30 (2027-01-30)

Another version.

## 1.2.2 (2027-01-29)

END

page v1.2.3
[[ $(head -1 "$root/page") == 'One sentence.' ]] || { echo 'the page does not open on its sentence'; exit 1; }
holds '## Highlights'
holds '![A window](https://raw.githubusercontent.com/jterrazz/spwn/v1.2.3/docs/_assets/a.webp)'
holds '[the guide](https://github.com/jterrazz/spwn/blob/v1.2.3/docs/guides/update.md)'
holds '[a site](https://example.com/docs/x)'
holds '## not a section'
holds 'spwn/v1.2.3/scripts/install/install.sh'
lacks 'Another version.'
lacks '### '

refused v1.2.2 'says nothing of 1.2.2'
refused v9.9.9 'says nothing of 9.9.9'
refused 1.2.3 'not a release tag'
refused 'v1.2.3;id' 'not a release tag'
refused v1.2.4-rc.1 'says nothing of 1.2.4-rc.1'

perl -pi -e 's/^## Unreleased$/## Unreleased\n\n- A line that waits./' "$log"
refused v1.2.3 'wait under Unreleased'
page v1.2.4-rc.1
holds '- A line that waits.'
holds 'This is a preview.'
lacks 'install.sh'

# invariant: the changelog of the repository makes the page of each version it names.
log=$root/released.md
awk '/^## /{waits = ($2 == "Unreleased")} !waits || /^## /' CHANGELOG.md > "$log"
for version in $(awk '/^## [0-9]/{print $2}' CHANGELOG.md); do page "v$version"; done
echo 'release notes: every case holds'
