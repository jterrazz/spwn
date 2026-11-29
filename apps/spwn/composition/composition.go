package composition

import (
	"slices"

	"spwn.sh/core/call"
	"spwn.sh/primitives/board"
)

// value: the name the specimen program answers to while today's `spwn` runs.
const Program = "spwn-next"

// invariant: the program is this list of bricks, and nothing else: a brick
// absent from it is not linked.
func Calls() []call.Handler {
	return slices.Concat(
		board.Compose(),
	)
}
