#!/bin/sh
set -eu

# invariant: an engine about to be shipped carries no seam of a proof: a build that set `-X spwn.sh/app.<name>`
# says what this computer is or which ssh a login runs. Such a seam is refused before anything is bundled, whether
# GOFLAGS carry it, from the environment or from `go env -w`, which a build with `-trimpath` hides from what the
# engine records, or the engine's own record of its build does.
engine="$1"
if go env GOFLAGS | grep -q 'spwn\.sh/app\.' || go version -m "$engine" | grep -Eq -- "-X[ =]['\"]?spwn\.sh/app\."; then
	echo "refused: $engine was built with a seam of a proof, -X spwn.sh/app., which no shipped engine carries" >&2
	exit 1
fi
