#!/bin/bash
set -eu
mark=/var/tmp/harbour-press
case "$(cat "$mark" 2>/dev/null || true)" in
  "an Apple press to throw away, inked on "????-??-??) ;;
  *) new=$(mktemp /var/tmp/.harbour-press.XXXXXX)
     printf 'an Apple press to throw away, inked on %s\n' "$(date -u +%F)" > "$new"
     chmod 0644 "$new"
     mv -f "$new" "$mark" ;;
esac
cat "$mark"
