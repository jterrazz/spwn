#!/bin/sh
set -eu

# invariant: an engine about to be shipped carries no seam of a proof: a build that set `-X spwn.sh/app.<name>`
# says what this computer is or which ssh a login runs. Such a seam is refused before anything is bundled, whether
# GOFLAGS carry it, from the environment or from `go env -w`, which a build with `-trimpath` hides from what the
# engine records, or the engine's own record of its build does. What `go` failed to print holds no seam to find, so an
# engine is passed only once both were read.
engine="$1"
if ! flags=$(go env GOFLAGS 2>/dev/null); then
	echo "refused: go env cannot say the GOFLAGS of this host, so whether a seam of a proof reached $engine is unknown" >&2
	exit 1
fi
if ! record=$(go version -m "$engine" 2>/dev/null); then
	echo "refused: go version -m cannot read $engine, so whether a seam of a proof reached its build is unknown" >&2
	exit 1
fi
if printf '%s\n' "$flags" | grep -q 'spwn\.sh/app\.' || printf '%s\n' "$record" | grep -Eq -- "-X[ =]['\"]?spwn\.sh/app\."; then
	echo "refused: $engine was built with a seam of a proof, -X spwn.sh/app., which no shipped engine carries" >&2
	exit 1
fi
