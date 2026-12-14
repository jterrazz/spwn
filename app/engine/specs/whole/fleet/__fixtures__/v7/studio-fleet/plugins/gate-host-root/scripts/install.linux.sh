#!/bin/bash
set -eu
U=${SUDO_USER:?gate-host-root: the user the engine runs it for is not named}; UID_=${SUDO_UID:?gate-host-root: no uid}; GID_=${SUDO_GID:?gate-host-root: no gid}; G=$(id -gn "$U")
cat > /etc/sysctl.d/60-development.conf <<'CONF'
net.ipv4.ip_local_reserved_ports = 40000-42999
fs.inotify.max_user_instances = 1024
fs.inotify.max_user_watches = 1048576
CONF
sysctl -q --system
printf 'f /run/lock/heavy-run 0666 root root -\nd /gates/spwn-gates 0755 %s %s -\n' "$U" "$G" > /etc/tmpfiles.d/heavy-run.conf
systemd-tmpfiles --create /etc/tmpfiles.d/heavy-run.conf
cat > /usr/local/bin/netns-run <<'RUN'
#!/bin/bash
# usage: netns-run <command...>  runs the command as the calling user in a fresh network namespace that has only loopback: lo up, ports 40000-42999 reserved (the sysctl is per namespace)
[ $# -gt 0 ] || { echo "usage: netns-run <command...>" >&2; exit 2; }
exec sudo --preserve-env unshare -n -- /bin/bash -c 'ip link set lo up && sysctl -qw net.ipv4.ip_local_reserved_ports=40000-42999 || exit 70; u=$1 g=$2 p=$3 h=$4; shift 4; exec setpriv --reuid="$u" --regid="$g" --init-groups -- env PATH="$p" HOME="$h" USER="$(id -un "$u")" LOGNAME="$(id -un "$u")" "$@"' netns-run "$(id -u)" "$(id -g)" "$PATH" "$HOME" "$@"
RUN
chmod 0755 /usr/local/bin/netns-run
if [ ! -e /swapfile ]; then fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab && swapon /swapfile; fi
sed -i 's/\tdiscard,commit=30/\tcommit=30/' /etc/fstab
mib=$(awk '/^MemTotal:/ { print int($2 / 1024) }' /proc/meminfo)
TMP_SIZE=$(( mib * 2 / 5 < 16384 ? mib * 2 / 5 : 16384 ))M
GATES_SIZE=$(( mib * 3 / 10 < 12288 ? mib * 3 / 10 : 12288 ))M
if [ -r /etc/gate-host/sizes ]; then
  set_tmp=$(sed -n 's/^TMP_SIZE=\([1-9][0-9]*[KMG]\)$/\1/p' /etc/gate-host/sizes)
  set_gates=$(sed -n 's/^GATES_SIZE=\([1-9][0-9]*[KMG]\)$/\1/p' /etc/gate-host/sizes)
  TMP_SIZE=${set_tmp:-$TMP_SIZE}; GATES_SIZE=${set_gates:-$GATES_SIZE}
fi
echo "gate-host: /tmp $TMP_SIZE, /gates $GATES_SIZE in RAM"
grep -qP '^tmpfs\t/tmp\t' /etc/fstab || printf 'tmpfs\t/tmp\ttmpfs\tsize=%s,mode=1777,nosuid,nodev\t0 0\n' "$TMP_SIZE" >> /etc/fstab
grep -qP '^tmpfs\t/gates\t' /etc/fstab || printf 'tmpfs\t/gates\ttmpfs\tsize=%s,mode=0755,uid=%s,gid=%s,nosuid,nodev\t0 0\n' "$GATES_SIZE" "$UID_" "$GID_" >> /etc/fstab
sed -i -E "s#^(tmpfs\t/tmp\t.*size=)[^,]+#\1$TMP_SIZE#; s#^(tmpfs\t/gates\t.*size=)[^,]+#\1$GATES_SIZE#" /etc/fstab
mkdir -p /gates
systemctl enable --now fstrim.timer >/dev/null 2>&1
echo PROVISIONED-ROOT
