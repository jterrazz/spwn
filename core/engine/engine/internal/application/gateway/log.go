package gateway

import (
	"context"

	"spwn.sh/core/engine/engine/contract"
)

// value: what the engine wrote while it ran, as `logs` reads it, wherever it is kept: one adapter reads it from the
// folder of the program's state, and another may keep it instead behind the same port.
type Log interface {
	// invariant: each is handed at once every line written so far, oldest first, none when there is none; while it
	// follows, it is handed each line written after, in their order, until the context is done, and it answers nil then.
	Read(ctx context.Context, follow bool, each func([]contract.Line)) error
	// value: the file the engine writes its lines to, for a plan to name it; empty when it writes none.
	File() string
}
