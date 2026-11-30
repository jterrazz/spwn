package migrations

import (
	memory "spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/migrations/internal/domain"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

// value: the chain, in order: the memory starts empty, and holds no kept store yet, so no step is written.
var steps = []memory.Step{}

// value: the steps the memory runs when the engine opens it.
func Chain() []memory.Step { return steps }

// invariant: the program is refused when it is composed if a kept store's shape has no step, never when the memory
// is opened.
func Check(stores []record.Store) error { return domain.Owed(stores, steps) }

// value: the print of a shape, which a step names a kept store with.
func Print(document schema.Described) string { return domain.Print(document) }
