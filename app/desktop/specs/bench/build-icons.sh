#!/bin/sh
set -eu

cd "$(dirname "$0")/../../native/icons"

# invariant: the icons are drawn from the three SVGs of `source/` and from nothing else: `png` renders them by
# rsvg-convert, on any host that has it; `icns` packs the rendered set by macOS's iconutil. Below 64 px the Dock
# icon is the one redrawn at 32, `spwn-icon-32.svg`, never the master shrunk; the menu bar glyph is black on alpha,
# in its four forms (plain, need, wave, slashed), at 18 and 16 pt, each at 1x and 2x, the template macOS tints.

render() {
    rsvg-convert --width "$2" --height "$2" --format png --output "$3" "source/$1"
}

case "${1:-}" in
png)
    mkdir -p spwn.iconset
    for size in 16 32; do
        render spwn-icon-32.svg "$size" "spwn.iconset/icon_${size}x${size}.png"
    done
    render spwn-icon-32.svg 32 spwn.iconset/icon_16x16@2x.png
    for size in 64 128 256 512 1024; do
        render spwn-icon.svg "$size" "spwn.iconset/master_${size}.png"
    done
    mv spwn.iconset/master_64.png spwn.iconset/icon_32x32@2x.png
    mv spwn.iconset/master_128.png spwn.iconset/icon_128x128.png
    cp spwn.iconset/master_256.png spwn.iconset/icon_128x128@2x.png
    mv spwn.iconset/master_256.png spwn.iconset/icon_256x256.png
    cp spwn.iconset/master_512.png spwn.iconset/icon_256x256@2x.png
    mv spwn.iconset/master_512.png spwn.iconset/icon_512x512.png
    mv spwn.iconset/master_1024.png spwn.iconset/icon_512x512@2x.png
    cp spwn.iconset/icon_32x32.png 32x32.png
    cp spwn.iconset/icon_128x128.png 128x128.png
    cp spwn.iconset/icon_128x128@2x.png 128x128@2x.png
    cp spwn.iconset/icon_512x512@2x.png icon.png
    for form in "" -need -wave -slashed; do
        render "spwn-glyph$form.svg" 18 "glyph$form.png"
        render "spwn-glyph$form.svg" 36 "glyph$form@2x.png"
        render "spwn-glyph$form.svg" 16 "glyph$form-16.png"
        render "spwn-glyph$form.svg" 32 "glyph$form-16@2x.png"
    done
    ;;
icns)
    iconutil --convert icns --output icon.icns spwn.iconset
    ;;
*)
    echo "usage: build-icons.sh png | icns" >&2
    exit 2
    ;;
esac
