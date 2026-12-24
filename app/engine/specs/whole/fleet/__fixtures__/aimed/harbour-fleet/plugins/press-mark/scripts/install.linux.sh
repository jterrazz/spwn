#!/bin/bash
set -eu
printf 'vm.overcommit_memory = 1\n' > /etc/sysctl.d/90-harbour.conf
sysctl -q -p /etc/sysctl.d/90-harbour.conf
if ! swapon --show=NAME --noheadings | grep -qx /swapfile; then
  if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile
    chmod 0600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  swapon /swapfile
fi
grep -q '^/swapfile ' /etc/fstab || printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
echo "press-mark: overcommit $(cat /proc/sys/vm/overcommit_memory), swap $(swapon --show=SIZE --noheadings /swapfile)"
mark=/var/tmp/harbour-press
case "$(cat "$mark" 2>/dev/null || true)" in
  "a press to throw away, inked on "????-??-??) ;;
  *) new=$(mktemp /var/tmp/.harbour-press.XXXXXX)
     printf 'a press to throw away, inked on %s\n' "$(date -u +%F)" > "$new"
     chmod 0644 "$new"
     mv -f "$new" "$mark" ;;
esac
cat "$mark"
