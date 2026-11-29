package composition

import (
	"slices"

	"spwn.sh/core/call"
	"spwn.sh/primitives/board"
	"spwn.sh/spaces/agent/agents"
	"spwn.sh/spaces/machine/accounts"
	"spwn.sh/spaces/machine/machines"
	"spwn.sh/spaces/machine/settings"
)

// value: the name the specimen program answers to.
const Program = "spwn-next"

// invariant: the program is this list of bricks, and nothing else: a brick absent from it is not linked. A brick
// that needs another is handed the calls of the program, and asks through the contract of the one it needs. A
// slot is filled by code here and nowhere else: the brick that owns the slot receives its fillers, one line each.
func Calls() []call.Handler {
	peers := &call.Router{}
	calls := slices.Concat(
		board.Compose(),
		machines.Compose(),
		settings.Compose(peers, accounts.Fillers()...),
		agents.Compose(peers),
	)
	peers.List(calls...)
	return calls
}
