#!/usr/bin/env bash
# invariant: a cell is entered here, as root by `sudo -n`, on a marked guest alone, for one folder of a run `run.sh`
# began: a cgroup of its own bounds its processes and memory, `timeout` bounds its time as root, and `unshare` gives it
# private mount, pid, net, ipc and uts namespaces that `inside.sh` builds the cell in. However it ends, the cell's
# processes are killed by its cgroup, its cgroup and every folder of it but `meta` are removed; its opener reads
# `meta` and removes it.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd -P)
refuse() {
	echo "refused: $*" >&2
	exit 2
}

[[ $EUID -eq 0 ]] || refuse "a cell is entered as root, by sudo"
[[ -f /var/tmp/spwn-proof-guest ]] && grep -Eqx -f "$here/marker.regex" /var/tmp/spwn-proof-guest ||
	refuse "a cell is entered on a guest whose /var/tmp/spwn-proof-guest says it is a throwaway one, and this one does not"

cell=$(realpath -e "${1:-}")
[[ $cell =~ ^/var/tmp/spwn-r/run-[A-Za-z0-9]{6}/cells/cell-[A-Za-z0-9]{6}$ ]] || refuse "$cell is no cell of a run"
run=$(basename "$(dirname "$(dirname "$cell")")")

declare -A said
while IFS='=' read -r key value; do
	said[$key]=$value
done <"$cell/meta/settings"
[[ ${said[limit]} =~ ^[0-9]{1,3}$ && ${said[memory]} =~ ^[0-9]{1,5}[kmg]$ ]] || refuse "the cell's limit or memory is not a bound"

group=/sys/fs/cgroup/spwn-r/$run/$(basename "$cell")
ended() {
	[[ -e $group/cgroup.kill ]] && echo 1 >"$group/cgroup.kill"
	for _ in $(seq 100); do
		[[ -d $group ]] || break
		rmdir "$group" 2>/dev/null || sleep 0.02
	done
	rm -rf --one-file-system "$cell/tmp" "$cell/layer"
	sync -f "/var/tmp/spwn-r/$run"
	fstrim "/var/tmp/spwn-r/$run"
}
trap ended EXIT

mkdir "$group"
echo 512 >"$group/pids.max"
echo "${said[memory]}" >"$group/memory.max"
install -d -m 1777 -o root -g root "$cell/tmp"

layer=none
if [[ -d $cell/meta/users ]]; then
	key=$(cd "$cell/meta/users" && find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum)
	layer=/var/tmp/spwn-r/$run/layers/${key:0:16}
	mkdir -p "/var/tmp/spwn-r/$run/layers"
	exec 9>"$layer.lock"
	flock 9
	[[ -f $layer/built ]] || "$here/layer.sh" "$cell/meta/users" "$layer"
	flock -u 9
	exec 9>&-
fi

set +e
bash -c 'echo $$ >"$1/cgroup.procs"; shift; exec "$@"' bound "$group" \
	timeout --kill-after=5 "${said[limit]}" \
	unshare --mount --pid --net --ipc --uts --fork --kill-child --propagation private "$here/inside.sh" "$cell" "$layer"
code=$?
set -e
exit "$code"
