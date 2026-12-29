#!/usr/bin/env bash
# invariant: a run of cells, as root by `sudo -n`, on a marked guest alone. `begin <holder pid> <uid:gid>` sweeps the
# runs whose holder is gone, then makes one sparse 4 GiB ext4 image, mounts it with discard at
# /var/tmp/spwn-r/run-XXXXXX for the opener, and a cgroup of the same name whose children are the cells; it prints the
# run's folder. `end <folder>` kills every process of the run's cgroup, which is the run's token, removes its cgroups,
# unmounts and deletes its image. `sweep` ends every run whose holder is gone.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd -P)
top=/var/tmp/spwn-r
groups=/sys/fs/cgroup/spwn-r
refuse() {
	echo "refused: $*" >&2
	exit 2
}

[[ $EUID -eq 0 ]] || refuse "a run is begun and ended as root, by sudo"
if [[ ! -f /var/tmp/spwn-proof-guest ]] || ! grep -Eqx -f "$here/marker.regex" /var/tmp/spwn-proof-guest; then
	refuse "a run is begun on a guest whose /var/tmp/spwn-proof-guest says it is a throwaway one, and this one does not"
fi

finish() {
	local run=$1
	if [[ -d $groups/$run ]]; then
		echo 1 >"$groups/$run/cgroup.kill"
		for _ in $(seq 100); do
			find "$groups/$run" -mindepth 1 -depth -type d -exec rmdir {} + 2>/dev/null || true
			rmdir "$groups/$run" 2>/dev/null && break
			sleep 0.05
		done
	fi
	if mountpoint -q "$top/$run"; then
		umount "$top/$run" 2>/dev/null || umount -l "$top/$run"
	fi
	rm -f "$top/$run.img" "$top/$run.holder"
	rmdir "$top/$run" 2>/dev/null || true
}

sweep() {
	local holder
	for holder in "$top"/run-*.holder; do
		[[ -e $holder ]] || continue
		kill -0 "$(<"$holder")" 2>/dev/null || finish "$(basename "$holder" .holder)"
	done
}

case ${1:-} in
begin)
	[[ ${2:-} =~ ^[0-9]+$ && ${3:-} =~ ^[0-9]+:[0-9]+$ ]] || refuse "begin is given the holder's pid and the opener's uid:gid"
	sweep
	install -d -m 0755 -o root -g root "$top"
	folder=$(mktemp -d "$top/run-XXXXXX")
	run=$(basename "$folder")
	echo "$2" >"$top/$run.holder"
	truncate -s 4G "$top/$run.img"
	mkfs.ext4 -q -F -E lazy_itable_init=1,lazy_journal_init=1 "$top/$run.img"
	mount -o loop,discard,nodev "$top/$run.img" "$folder"
	install -d -m 0755 -o "${3%:*}" -g "${3#*:}" "$folder/cells" "$folder/ran"
	chown "$3" "$folder"
	mkdir -p "$groups"
	echo "+memory +pids" >"$groups/cgroup.subtree_control"
	mkdir "$groups/$run"
	echo "+memory +pids" >"$groups/$run/cgroup.subtree_control"
	echo "$folder"
	;;
end)
	folder=$(realpath -e "${2:-}")
	[[ $folder =~ ^$top/run-[A-Za-z0-9]{6}$ ]] || refuse "$folder is no run"
	finish "$(basename "$folder")"
	;;
sweep)
	sweep
	;;
*)
	refuse "run.sh begins, ends or sweeps a run"
	;;
esac
