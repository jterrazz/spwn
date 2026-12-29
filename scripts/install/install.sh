#!/bin/sh
# invariant: Spwn is put on this Mac for the one person who runs this, with no sudo and nothing written outside their
# home, as one channel: the release unless the first word names `next`. Each channel's words are the table's
# (`packages/core/kernel/program/channels.ts`, held equal by `specs/architecture/channels`): its app in `~/Applications`,
# held to the sum its release page names before anything of it runs, and one link, `~/.local/bin/<its command>`, to
# the command line inside it. A name already taken at either place is refused before anything is fetched, so nothing
# of another channel or another program is ever replaced. A run that fails leaves nothing of its own behind.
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
    *) refused "no release is built for $(uname -m)" ;;
esac
archive="${program}_darwin_${arch}.tar.gz"

mkdir -p "$HOME/Applications" "$HOME/.local/bin"
apps="$(cd "$HOME/Applications" && pwd -P)"
link="$HOME/.local/bin/$program"
[ ! -e "$apps/$app" ] && [ ! -L "$apps/$app" ] || refused "$apps/$app is already there: move it aside before installing again"
[ ! -e "$link" ] && [ ! -L "$link" ] || refused "$link is already there, and it is not yours to replace: move it aside, then run this again"

lock="$apps/.$app.install-lock"
if ! mkdir -m 700 "$lock"; then
    said "Could not create $lock. $app may have an installation in progress."
    said 'Check active installers with ps -ax and inspect the lock with ls -la.'
    refused "After an interruption, use rmdir on the empty directory only after confirming no installer is running for $app."
fi
work=
reserved=
linked=
cleanup() {
    if [ -n "$linked" ] && [ "$(readlink "$link")" = "$apps/$app/$inside" ]; then
        rm -f "$link"
    fi
    if [ -n "$reserved" ]; then rmdir "$apps/$app" 2>/dev/null || true; fi
    if [ -n "$work" ]; then rm -rf "$work"; fi
    rmdir "$lock"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
work="$(mktemp -d "$apps/.$app.XXXXXX")"
staged="$work/bundle"

fetched() {
    curl --fail --silent --show-error --location --proto =https --proto-redir =https --max-time 600 --output "$work/$1" -- "$releases/$1" || refused "the release page did not give $1"
}
fetched checksums.txt
fetched "$archive"

expected="$(while read -r sum name; do [ "$name" = "$archive" ] && echo "$sum"; done < "$work/checksums.txt"; true)"
[ -n "$expected" ] || refused "the release names no sum for $archive"
actual="$(shasum -a 256 "$work/$archive")"
[ "${actual%% *}" = "$expected" ] || refused "$archive is not what the release page names, so nothing of it was installed"

mkdir "$staged"
tar -xzf "$work/$archive" -C "$staged" || refused "$archive could not be unpacked"
[ -x "$staged/$inside" ] || refused "$archive holds no program at $inside"
"$staged/$inside" --version > /dev/null 2>&1 || refused "the program of $archive does not answer, so nothing of it was installed"

mkdir "$apps/$app" || refused "$apps/$app is already there"
reserved=yes
if [ -e "$link" ] || [ -L "$link" ] || ! ln -s "$apps/$app/$inside" "$link"; then
    refused "$link could not be made"
fi
linked=yes
mv "$staged/Contents" "$apps/$app/" || refused "$app could not be placed"
linked=
reserved=

echo "${app%.app} is in $apps/$app, and \`$program\` runs it from $link."
case ":$PATH:" in
    *":$HOME/.local/bin:"*) ;;
    *) echo "$HOME/.local/bin is not on your PATH: add it to run \`$program\` by its name." ;;
esac
