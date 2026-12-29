#!/usr/bin/env bash
# invariant: the users a cell declares are made once per run and per set, as root, under the lock `enter.sh` holds:
# in a private mount namespace, an overlay over the guest's root whose upper folder is the layer, where `useradd` and
# `chpasswd` write the accounts; each sudoers file is checked by visudo and kept beside it. The cells that declare the
# same set stack the layer under their own root, read-only, so no account is made twice and none reaches the guest.
set -euo pipefail

users=$1
layer=$2

rm -rf "$layer"
mkdir -p "$layer/upper" "$layer/work" "$layer/merged" "$layer/sudoers"
unshare --mount --propagation private bash -euo pipefail -s -- "$users" "$layer" <<'LAYER'
users=$1
layer=$2
mount -t overlay spwn-layer -o "lowerdir=/,upperdir=$layer/upper,workdir=$layer/work" "$layer/merged"
for declared in "$users"/*/; do
	name=$(basename "$declared")
	[[ $name =~ ^[a-z_][a-z0-9_-]{0,30}$ ]] || exit 2
	chroot "$layer/merged" useradd --home-dir "/tmp/home/$name" --no-create-home --shell /bin/bash "$name"
	if [[ -f $declared/password ]]; then
		printf "%s:%s\n" "$name" "$(<"$declared/password")" | chroot "$layer/merged" chpasswd
	fi
	if [[ -f $declared/sudoers ]]; then
		install -m 0440 -o root -g root "$declared/sudoers" "$layer/sudoers/$name"
		visudo -cqf "$layer/sudoers/$name"
	fi
done
LAYER
rm -rf "$layer/work" "$layer/merged"
touch "$layer/built"
