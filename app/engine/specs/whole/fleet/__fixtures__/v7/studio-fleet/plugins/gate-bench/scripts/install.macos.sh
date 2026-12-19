#!/bin/bash
set -eu
f=/var/tmp/spwn-proof-guest
case "$(cat "$f" 2>/dev/null || true)" in
  "tmp-desktop1-build throwaway guest, marked for T0-KIT by amendment 10, "????-??-??) ;;
  *) t=$(mktemp /var/tmp/.spwn-proof-guest.XXXXXX)
     printf 'tmp-desktop1-build throwaway guest, marked for T0-KIT by amendment 10, %s\n' "$(date -u +%F)" > "$t"
     chmod 0644 "$t"
     mv -f "$t" "$f" ;;
esac
cat "$f"
