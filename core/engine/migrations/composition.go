package migrations

import (
	"context"

	memory "spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/migrations/internal/domain"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

// value: the chain, in order. The memory starts empty: the first kept store, the journal's, starts empty too, since
// nothing of the released program is read.
var steps = []memory.Step{
	{Number: 1, Says: "the journal is kept, and starts empty", Shapes: map[string]string{"journal.lines": "2c7cc6bb1f1dffb7"}, Change: func(context.Context, memory.Rows) error { return nil }},
}

// value: the steps the memory runs when the engine opens it.
func Chain() []memory.Step { return steps }

// invariant: the program is refused when it is composed if a kept store's shape has no step, never when the memory
// is opened.
func Check(stores []record.Store) error { return domain.Owed(stores, steps) }

// value: the print of a shape, which a step names a kept store with.
func Print(document schema.Described) string { return domain.Print(document) }
