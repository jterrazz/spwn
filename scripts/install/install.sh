#!/bin/sh
# invariant: Spwn is put on this Mac for the one person who runs this, with no sudo and nothing written outside their
# home, as one channel: the release unless the first word names `next`. Each channel's words are the table's
# (`core/kernel/configuration/channels.ts`, held equal by `specs/architecture/channels`): its app in `~/Applications`,
# held to the sum its release page names before anything of it runs, and one link, `~/.local/bin/<its command>`, to
# the command line inside it. A name already taken at either place is refused before anything is fetched, so nothing
# of another channel or another program, the old Spwn's `station` and `tart` among them, is ever replaced. A run that
# fails leaves nothing of its own behind.
set -eu

said() {
    echo "spwn install: $1" >&2
}

refused() {
    said "$1"
    exit 1
}

channel="${1:-release}"
case "$channel" in
    release) program=spwn; app="Spwn.app" ;;
    next) program=spwn-next; app="Spwn Next.app" ;;
    *) refused "$channel is no channel: name release, or next" ;;
esac
inside="Contents/Resources/bin/spwn"
# value: where a release is fetched from: the newest of the stable line on GitHub, each channel's archive by its name.
releases="https://github.com/jterrazz/spwn/releases/latest/download"

[ "$(uname -s)" = Darwin ] || refused "${app%.app} runs on macOS alone, and this is $(uname -s)"
[ "$(id -u)" != 0 ] || refused "run it as yourself, never with sudo: everything it puts lands in your home"
case "${HOME:-}" in
    /*) ;;
    *) refused "HOME is no absolute path, so there is no home to install into" ;;
esac
case "$(uname -m)" in
    arm64 | aarch64) arch=arm64 ;;
    x86_64) arch=amd64 ;;
    *) refused "no release is built for $(uname -m)" ;;
esac
archive="${program}_darwin_${arch}.tar.gz"

mkdir -p "$HOME/Applications" "$HOME/.local/bin"
apps="$(cd "$HOME/Applications" && pwd -P)"
link="$HOME/.local/bin/$program"
[ ! -e "$apps/$app" ] && [ ! -L "$apps/$app" ] || refused "$apps/$app is already there: run \`$program upgrade\` to bring it to the newest version"
[ ! -e "$link" ] && [ ! -L "$link" ] || refused "$link is already there, and it is not yours to replace: move it aside, then run this again"

work="$(mktemp -d "${TMPDIR:-/tmp}/$program-install.XXXXXX")"
staged="$apps/.$app.next"
trap 'rm -rf "$work" "$staged"' EXIT

fetched() {
    curl --fail --silent --show-error --location --proto =https --proto-redir =https --max-time 600 --output "$work/$1" -- "$releases/$1" || refused "the release page did not give $1"
}
fetched checksums.txt
fetched "$archive"

expected="$(while read -r sum name; do [ "$name" = "$archive" ] && echo "$sum"; done < "$work/checksums.txt"; true)"
[ -n "$expected" ] || refused "the release names no sum for $archive"
actual="$(shasum -a 256 "$work/$archive")"
[ "${actual%% *}" = "$expected" ] || refused "$archive is not what the release page names, so nothing of it was installed"

rm -rf "$staged"
mkdir "$staged"
tar -xzf "$work/$archive" -C "$staged" || refused "$archive could not be unpacked"
[ -x "$staged/$inside" ] || refused "$archive holds no program at $inside"
"$staged/$inside" --version > /dev/null 2>&1 || refused "the program of $archive does not answer, so nothing of it was installed"

mv "$staged" "$apps/$app"
ln -s "$apps/$app/$inside" "$link" || {
    rm -rf "$apps/$app"
    refused "$link could not be made, so the app was taken away again"
}

echo "${app%.app} is in $apps/$app, and \`$program\` runs it from $link."
case ":$PATH:" in
    *":$HOME/.local/bin:"*) ;;
    *) echo "$HOME/.local/bin is not on your PATH: add it to run \`$program\` by its name." ;;
esac
