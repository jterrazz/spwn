package app

import (
	"slices"

	"spwn.sh/core"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/primitives/board"
	"spwn.sh/store"
)

// value: the name the specimen program answers to.
const Program = "spwn"

// value: the program, composed: every call it answers, and every part that gives through the API, the core's own
// first, which is what a host is generated from.
type Composed struct {
	Calls []call.Handler
	Parts []extension.Extension
	// value: every section of the configuration a unit of the program declares, which its reference page is written
	// from.
	Sections []configuration.Section
}

// invariant: the program is the core, the primitives it lists, and the extensions of `extensions.go`; nothing else is
// linked.
func Compose() (Composed, error) {
	return Over(core.World{Effects: store.Effects}, Extensions...)
}

// invariant: the program composes with any list of extensions, the empty one included: the proofs hand it none, or
// the specimen, and the core does not change. It names no brick of a space: the core is composed by `core/core.go`.
func Over(world core.World, extensions ...extension.Extension) (Composed, error) {
	composed, err := core.Compose(world, extensions...)
	if err != nil {
		return Composed{}, err
	}
	calls := slices.Concat(board.Compose(), composed.Calls, core.Agents(composed))
	return Composed{Calls: calls, Parts: composed.Parts, Sections: composed.Sections}, nil
}
