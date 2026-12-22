#!/bin/sh
# invariant: the command of an app dragged from its disk image, linked once by the person who names that app: one link,
# `~/.local/bin/<its command>`, to the command line inside it, with no sudo and nothing downloaded. Only an app at rest
# in a folder an uninstall knows is linked, never one still on its image. A name already taken is refused and left as it
# is, whoever's it is, so the other channel keeps its own; the same link, already there, is said and left.
set -eu

refused() {
    echo "spwn link: $1" >&2
    exit 1
}

# value: the channel's words, as `specs/shipped/__setup__/words.ts` says them.
[ -n "${SPWN_APP:-}" ] && [ -n "${SPWN_LEAF:-}" ] || refused "it takes the words of a channel: evaluate specs/shipped/__setup__/words.ts first"
[ "$#" = 1 ] || refused "it is given one word: the app to link, by its path"
[ "$(uname -s)" = Darwin ] || refused "the app runs on macOS alone, and this is $(uname -s)"
[ "$(id -u)" != 0 ] || refused "run it as yourself, never with sudo: the link lands in your home"
case "${HOME:-}" in
    /*) ;;
    *) refused "HOME is no absolute path, so there is no home to link into" ;;
esac
# value: the path of the app, without the slash that would follow a link, and never read as an option.
app="$1"
while [ "$app" != "${app%/}" ]; do app="${app%/}"; done
case "$app" in -*) app="./$app" ;; esac
name="$(basename "$app")"
program="$SPWN_LEAF"
[ "$name" = "$SPWN_APP.app" ] || refused "$name is not the app of this channel, $SPWN_APP.app"
[ -d "$app" ] && [ ! -L "$app" ] || refused "$app is no app"
folder="$(cd "$(dirname "$app")" && pwd -P)"
own=
[ -L "$HOME/Applications" ] || own="$(cd "$HOME/Applications" 2> /dev/null && pwd -P)" || own=
[ "$folder" = /Applications ] || [ "$folder" = "$own" ] || refused "$folder is not where apps are kept: drag $name into /Applications or ~/Applications first"
target="$folder/$name/Contents/Resources/bin/spwn"
[ -x "$target" ] || refused "$app holds no command line"

link="$HOME/.local/bin/$program"
if [ -L "$link" ] && [ "$(readlink "$link")" = "$target" ]; then
    echo "\`$program\` already runs $folder/$name."
    exit 0
fi
[ ! -e "$link" ] && [ ! -L "$link" ] || refused "$link is already there, and it is not yours to replace: move it aside, then run this again"
mkdir -p "$HOME/.local/bin"
ln -s "$target" "$link" || refused "$link could not be made"
echo "\`$program\` runs $folder/$name from $link."
case ":$PATH:" in
    *":$HOME/.local/bin:"*) ;;
    *) echo "$HOME/.local/bin is not on your PATH: add it to run \`$program\` by its name." ;;
esac
