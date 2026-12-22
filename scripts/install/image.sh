#!/bin/sh
# invariant: a disk image to drag the app from, made of one built app and of nothing else: the app, beside a link to
# the folder of the apps every account shares. It is made on a Mac, published by nobody here and never opened. An app
# whose signature does not hold is refused, as is a file already at the image's name; a run that fails leaves none.
set -eu

refused() {
    echo "spwn image: $1" >&2
    exit 1
}

# value: the channel's words, as `specs/shipped/__setup__/words.ts` says them.
[ -n "${SPWN_APP:-}" ] || refused "it takes the words of a channel: evaluate specs/shipped/__setup__/words.ts first"
[ "$#" = 2 ] || refused "it is given two words: the app built, and the image to make"
[ "$(uname -s)" = Darwin ] || refused "a disk image is made on macOS alone, and this is $(uname -s)"
# value: the two paths, without the slash that would follow a link, and never read as an option.
app="$1"
while [ "$app" != "${app%/}" ]; do app="${app%/}"; done
image="$2"
case "$app" in -*) app="./$app" ;; esac
case "$image" in -*) image="./$image" ;; esac
name="$(basename "$app")"
[ "$name" = "$SPWN_APP.app" ] || refused "$name is not the app of this channel, $SPWN_APP.app"
case "$image" in
    *.dmg) ;;
    *) refused "$image does not end in .dmg" ;;
esac
[ -d "$app" ] && [ ! -L "$app" ] || refused "$app is no app"
[ ! -e "$image" ] && [ ! -L "$image" ] || refused "$image is already there"
codesign --verify --strict "$app" || refused "the signature of $app does not hold, so macOS would refuse it once dragged"

work="$(mktemp -d "$(dirname "$image")/.spwn-image.XXXXXX")"
trap 'rm -rf "$work"' EXIT
trap 'exit 1' HUP INT TERM
mkdir "$work/image"
ditto "$app" "$work/image/$name" || refused "$app could not be copied"
ln -s /Applications "$work/image/Applications"
hdiutil create -quiet -volname "$SPWN_APP" -srcfolder "$work/image" -fs APFS -format ULFO "$work/made.dmg" || refused "the image could not be made"
ln "$work/made.dmg" "$image" || refused "$image could not be written"
echo "$image holds $name, to drag into Applications."
