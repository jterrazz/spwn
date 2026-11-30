#!/bin/sh
set -eu

# invariant: an engine about to be shipped carries no seam of a proof: a build that set `-X spwn.sh/app.<name>`,
# by its line or by the GOFLAGS of the host that built it, says what this computer is or which ssh a login runs, and
# is refused before anything is bundled.
engine="$1"
if go version -m "$engine" | grep -Eq -- "-X[ =]['\"]?spwn\.sh/app\."; then
	echo "refused: $engine was built with a seam of a proof, -X spwn.sh/app., which no shipped engine carries" >&2
	exit 1
fi
