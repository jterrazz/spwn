#!/usr/bin/env bash
# invariant: what `make mac-real` runs, in the marked macOS VM: the sweep, then the suites of the contract tier, routed
# to one bun test process, then the sweep again however they ended. The sweep removes every folder /private/tmp/spwn-m-* and
# boots out every launchd label com.spwn.test.* of the user's gui and user domains, so what a killed run left, even
# by kill -9, is gone before the next run starts.
set -euo pipefail

uid=$(id -u)
sweep() {
	local domain label
	rm -rf /private/tmp/spwn-m-*
	for domain in "gui/$uid" "user/$uid"; do
		for label in $(launchctl print "$domain" 2>/dev/null | grep -oE 'com\.spwn\.test\.[A-Za-z0-9.]+' | sort -u); do
			launchctl bootout "$domain/$label" 2>/dev/null || true
		done
	done
}

sweep
trap sweep EXIT
bun packages/test/route/route.ts contract packages/test/specs/contract
