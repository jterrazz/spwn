package composition

import (
	"slices"

	"spwn.sh/core/call"
	"spwn.sh/primitives/board"
	"spwn.sh/spaces/machine/machines"
)

// value: the name the specimen program answers to.
const Program = "spwn-next"

// invariant: the program is this list of bricks, and nothing else: a brick absent from it is not linked.
func Calls() []call.Handler {
	return slices.Concat(
		board.Compose(),
		machines.Compose(),
	)
}
