#!/bin/bash
set -eu
who=${SUDO_USER:?press-root: the user the engine runs it for is not named}; uid=${SUDO_UID:?press-root: no uid}; gid=${SUDO_GID:?press-root: no gid}; group=$(id -gn "$who")
cat > /etc/sysctl.d/60-harbour.conf <<'CONF'
net.ipv4.ip_local_reserved_ports = 30000-31999
fs.inotify.max_user_instances = 512
fs.inotify.max_user_watches = 524288
CONF
sysctl -q --system
printf 'f /run/lock/ink 0666 root root -\nd /plates/proofs 0755 %s %s -\n' "$who" "$group" > /etc/tmpfiles.d/harbour.conf
systemd-tmpfiles --create /etc/tmpfiles.d/harbour.conf
cat > /usr/local/bin/ink-run <<'RUN'
#!/bin/bash
# usage: ink-run <command...>  runs the command as the caller in a network of its own that has loopback alone
[ $# -gt 0 ] || { echo "usage: ink-run <command...>" >&2; exit 2; }
exec sudo --preserve-env unshare -n -- /bin/bash -c 'ip link set lo up || exit 70; u=$1 g=$2 p=$3 h=$4; shift 4; exec setpriv --reuid="$u" --regid="$g" --init-groups -- env PATH="$p" HOME="$h" "$@"' ink-run "$(id -u)" "$(id -g)" "$PATH" "$HOME" "$@"
RUN
chmod 0755 /usr/local/bin/ink-run
if [ ! -e /swapfile ]; then fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab && swapon /swapfile; fi
sed -i 's/\tdiscard,commit=30/\tcommit=30/' /etc/fstab
mib=$(awk '/^MemTotal:/ { print int($2 / 1024) }' /proc/meminfo)
PLATES_SIZE=$(( mib / 4 < 8192 ? mib / 4 : 8192 ))M
PROOFS_SIZE=$(( mib / 5 < 4096 ? mib / 5 : 4096 ))M
if [ -r /etc/harbour/sizes ]; then
  said_plates=$(sed -n 's/^PLATES_SIZE=\([1-9][0-9]*[KMG]\)$/\1/p' /etc/harbour/sizes)
  said_proofs=$(sed -n 's/^PROOFS_SIZE=\([1-9][0-9]*[KMG]\)$/\1/p' /etc/harbour/sizes)
  PLATES_SIZE=${said_plates:-$PLATES_SIZE}; PROOFS_SIZE=${said_proofs:-$PROOFS_SIZE}
fi
echo "press-root: /plates $PLATES_SIZE, /var/proofs $PROOFS_SIZE in RAM"
grep -qP '^tmpfs\t/plates\t' /etc/fstab || printf 'tmpfs\t/plates\ttmpfs\tsize=%s,mode=0755,uid=%s,gid=%s,nosuid,nodev\t0 0\n' "$PLATES_SIZE" "$uid" "$gid" >> /etc/fstab
grep -qP '^tmpfs\t/var/proofs\t' /etc/fstab || printf 'tmpfs\t/var/proofs\ttmpfs\tsize=%s,mode=1777,nosuid,nodev\t0 0\n' "$PROOFS_SIZE" >> /etc/fstab
sed -i -E "s#^(tmpfs\t/plates\t.*size=)[^,]+#\1$PLATES_SIZE#; s#^(tmpfs\t/var/proofs\t.*size=)[^,]+#\1$PROOFS_SIZE#" /etc/fstab
mkdir -p /plates /var/proofs
systemctl enable --now fstrim.timer >/dev/null 2>&1
echo INKED-ROOT
