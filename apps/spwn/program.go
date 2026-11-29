package spwn

import (
	"slices"

	"spwn.sh/core/agent/agent"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/machine/engine"
	"spwn.sh/primitives/board"
)

// value: the name the specimen program answers to.
const Program = "spwn-next"

// invariant: the program is the core, the primitives it lists, and the extensions of `extensions.go`; nothing else is
// linked.
func Calls() ([]call.Handler, error) {
	return Over(engine.World{}, Extensions...)
}

// invariant: the program composes with any list of extensions, the empty one included: the proofs hand it none, or
// the specimen, and the core does not change.
func Over(world engine.World, extensions ...extension.Extension) ([]call.Handler, error) {
	core, err := engine.Compose(world, extensions...)
	if err != nil {
		return nil, err
	}
	return slices.Concat(board.Compose(), core.Calls, agent.Compose(core.Peers)), nil
}
