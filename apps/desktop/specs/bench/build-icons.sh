#!/bin/sh
set -eu

cd "$(dirname "$0")/../../native/icons"

# invariant: the icons are drawn from `source/` and from nothing else. `dock` resizes the Dock icon's Default
# appearance, `spwn-icon.png` (ictool's render of `AppIcon.icon`, on the 824 px tile of a 1024 px frame), to every
# size by macOS's sips, and packs the set by iconutil. `glyph` renders the menu bar glyph by rsvg-convert, on any host
# that has it: black on alpha, in its four forms (plain, need, wave, slashed), at 18 and 16 pt, each at 1x and 2x, the
# template macOS tints.

dock() {
    sips --resampleHeightWidth "$1" "$1" source/spwn-icon.png --out "$2" >/dev/null
}

glyph() {
    rsvg-convert --width "$2" --height "$2" --format png --output "$3" "source/$1"
}

case "${1:-}" in
dock)
    mkdir -p dock
    for size in 16 32 128 256 512; do
        dock "$size" "dock/icon_${size}x${size}.png"
        dock "$((size * 2))" "dock/icon_${size}x${size}@2x.png"
    done
    cp dock/icon_32x32.png 32x32.png
    cp dock/icon_128x128.png 128x128.png
    cp dock/icon_128x128@2x.png 128x128@2x.png
    cp dock/icon_512x512@2x.png icon.png
    # invariant: iconutil reads an iconset bundle with the native suffix.
    staging=$(mktemp -d)
    trap 'rm -rf "$staging"' EXIT
    cp -R dock "$staging/spwn.iconset"
    iconutil --convert icns --output icon.icns "$staging/spwn.iconset"
    ;;
glyph)
    for form in "" -need -wave -slashed; do
        glyph "spwn-glyph$form.svg" 18 "glyph$form.png"
        glyph "spwn-glyph$form.svg" 36 "glyph$form@2x.png"
        glyph "spwn-glyph$form.svg" 16 "glyph$form-16.png"
        glyph "spwn-glyph$form.svg" 32 "glyph$form-16@2x.png"
    done
    ;;
*)
    echo "usage: build-icons.sh dock | glyph" >&2
    exit 2
    ;;
esac
