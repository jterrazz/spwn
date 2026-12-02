#!/usr/bin/env bash
# invariant: the cell, built by the first process of its new namespaces, as root, before it becomes the init: an
# overlay over the guest's root on a bounded tmpfs, entered by pivot_root with the guest's root unmounted; a fresh
# /proc with /proc/sys read-only, a fresh /run, an empty /etc/sudoers.d, a /dev of six devices, its own devpts and a
# bounded /dev/shm; /tmp bound from the run's image; its own loopback, up, which /etc/hosts names the host on, since
# the guest's resolver is not in the cell. The declared users and their sudoers are
# made on the overlay; then the init starts the subject with the bounding set narrowed, as the opener with the
# opener's environment, mask and limits, unless it is declared root.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd -P)
init=$(realpath -e "$here/../../../../../.artifacts/sandbox/init")
cell=$1
accounts=$2
lower=/
[[ $accounts == none ]] || lower=$accounts/upper:/

declare -A said
while IFS='=' read -r key value; do
	said[$key]=$value
done <"$cell/meta/settings"
[[ ${said[size]} =~ ^[0-9]{1,5}[km]$ && ${said[uid]} =~ ^[0-9]+$ && ${said[gid]} =~ ^[0-9]+$ ]] || exit 2
[[ ${said[as]} == user || ${said[as]} == root ]] || exit 2

layer=$cell/layer
mount -t tmpfs -o "size=${said[size]},mode=0755" spwn-box "$layer"
mkdir "$layer/upper" "$layer/work" "$layer/root"
mount -t overlay spwn-root -o "lowerdir=$lower,upperdir=$layer/upper,workdir=$layer/work" "$layer/root"
root=$layer/root

mount -t proc -o nosuid,nodev,noexec proc "$root/proc"
mount --bind "$root/proc/sys" "$root/proc/sys"
mount -o remount,bind,ro "$root/proc/sys"
mount -t tmpfs -o size=16m,mode=0755,nosuid,nodev,noexec spwn-run "$root/run"
mkdir -m 0755 "$root/run/spwn-box" "$root/run/sshd" "$root/run/user"
mount --bind "$cell/meta" "$root/run/spwn-box"
mount --bind "$cell/tmp" "$root/tmp"
mount -t tmpfs -o size=1m,mode=0750 spwn-sudoers "$root/etc/sudoers.d"
if [[ $accounts != none ]]; then
	find "$accounts/sudoers" -maxdepth 1 -type f -exec cp -p {} "$root/etc/sudoers.d/" \;
fi
mount -t tmpfs -o size=1m,mode=0755,nosuid spwn-dev "$root/dev"
for device in null zero full random urandom; do
	touch "$root/dev/$device"
	mount --bind "/dev/$device" "$root/dev/$device"
done
mkdir -m 0755 "$root/dev/pts"
mkdir -m 1777 "$root/dev/shm"
mount -t devpts -o newinstance,ptmxmode=0666,mode=0620,gid=5,nosuid,noexec spwn-pts "$root/dev/pts"
mount -t tmpfs -o size=16m,mode=1777,nosuid,nodev spwn-shm "$root/dev/shm"
ln -s pts/ptmx "$root/dev/ptmx"
ln -s /proc/self/fd "$root/dev/fd"
ln -s /proc/self/fd/0 "$root/dev/stdin"
ln -s /proc/self/fd/1 "$root/dev/stdout"
ln -s /proc/self/fd/2 "$root/dev/stderr"
ip link set lo up

cd "$root"
mkdir .guest
pivot_root . .guest
cd /
umount -l /.guest
rmdir /.guest
printf '127.0.1.1\t%s\n' "$(hostname)" >>/etc/hosts

install -d -m 0755 -o root -g root /tmp/home
install -d -m 0700 -o "${said[uid]}" -g "${said[gid]}" "/run/user/${said[uid]}"
if [[ -d /run/spwn-box/users ]]; then
	for declared in /run/spwn-box/users/*/; do
		name=$(basename "$declared")
		[[ $name =~ ^[a-z_][a-z0-9_-]{0,30}$ ]] || exit 2
		install -d -m 0750 -o "$name" -g "$name" "/tmp/home/$name"
		install -d -m 0700 -o "$name" -g "$name" "/run/user/$(id -u "$name")"
	done
fi

umask "$(</run/spwn-box/umask)"
while read -r resource soft hard; do
	prlimit --pid $$ "--${resource,,}=$soft:$hard"
done </run/spwn-box/limits

mapfile -d '' -t words </run/spwn-box/argv
mapfile -d '' -t given </run/spwn-box/env
environment=()
for pair in "${given[@]}"; do
	[[ $pair == SUDO_* ]] || environment+=("$pair")
done
as=()
if [[ ${said[as]} == user ]]; then
	as=(setpriv --reuid "${said[uid]}" --regid "${said[gid]}" --init-groups --)
fi

cd "${said[cwd]}"
exec setpriv --bounding-set -sys_time,-sys_module,-sys_boot,-sys_rawio,-mknod,-sys_admin -- \
	"$init" "${as[@]}" env -i "${environment[@]}" "${words[@]}"
