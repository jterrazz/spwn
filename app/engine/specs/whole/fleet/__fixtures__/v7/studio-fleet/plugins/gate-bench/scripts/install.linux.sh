#!/bin/bash
set -eu
printf 'vm.overcommit_memory = 1\n' > /etc/sysctl.d/90-spwn-bench.conf
sysctl -q -p /etc/sysctl.d/90-spwn-bench.conf
if ! swapon --show=NAME --noheadings | grep -qx /swapfile; then
  if [ ! -f /swapfile ]; then
    fallocate -l 4G /swapfile
    chmod 0600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  swapon /swapfile
fi
grep -q '^/swapfile ' /etc/fstab || printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
echo "gate-bench: overcommit $(cat /proc/sys/vm/overcommit_memory), swap $(swapon --show=SIZE --noheadings /swapfile)"
f=/var/tmp/spwn-proof-guest
case "$(cat "$f" 2>/dev/null || true)" in
  "tmp-bench3 throwaway guest, marked for T0-KIT by amendment 10, "????-??-??) ;;
  *) t=$(mktemp /var/tmp/.spwn-proof-guest.XXXXXX)
     printf 'tmp-bench3 throwaway guest, marked for T0-KIT by amendment 10, %s\n' "$(date -u +%F)" > "$t"
     chmod 0644 "$t"
     mv -f "$t" "$f" ;;
esac
cat "$f"
