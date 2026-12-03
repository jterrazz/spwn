#!/usr/bin/env bash
# invariant: what `make mac-real` runs, in the marked macOS VM: the sweep, then every suite of the contract tier the tree
# holds, routed to one bun test process, then the sweep again however they ended. The sweep removes every folder /private/tmp/spwn-m-*,
# takes every keychain of those folders out of the user's search list, where a proof of signing puts its own while it
# signs, and boots out every launchd label com.spwn.test.* of the user's gui and user domains, so what a killed run
# left, even by kill -9, is gone before the next run starts.
set -euo pipefail

uid=$(id -u)
sweep() {
	local domain label keychain
	rm -rf /private/tmp/spwn-m-*
	for keychain in $(security list-keychains -d user | sed -e 's/^ *"//' -e 's/"$//' | grep '^/private/tmp/spwn-m-' || true); do
		security delete-keychain "$keychain" 2>/dev/null || true
	done
	for domain in "gui/$uid" "user/$uid"; do
		for label in $(launchctl print "$domain" 2>/dev/null | grep -oE 'com\.spwn\.test\.[A-Za-z0-9.]+' | sort -u); do
			launchctl bootout "$domain/$label" 2>/dev/null || true
		done
	done
}

# invariant: the sweep is global to the VM, so one run holds the VM at a time: a run takes the lock folder, and refuses
# while a live run holds it; a lock whose run is gone (killed by kill -9) is taken over.
lock=/private/tmp/spwn-m.lock
if ! mkdir "$lock" 2>/dev/null; then
	holder=$(cat "$lock/pid" 2>/dev/null || true)
	if [[ -n $holder ]] && kill -0 "$holder" 2>/dev/null; then
		echo "refused: make mac-real runs in this VM already (pid $holder holds $lock), and its sweep would remove that run's folders and labels" >&2
		exit 2
	fi
	rm -rf "$lock"
	mkdir "$lock"
fi
echo $$ >"$lock/pid"

sweep
trap 'sweep; rm -rf "$lock"' EXIT
bun packages/test/route/route.ts contract .
