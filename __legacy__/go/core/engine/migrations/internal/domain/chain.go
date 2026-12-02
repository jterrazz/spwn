package domain

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"strconv"

	memory "spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/migrations/contract"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

// value: the print of one shape: its description as data, hashed, so two shapes print the same only when they are
// the same.
func Print(document schema.Described) string {
	raw, err := json.Marshal(document.Describe())
	if err != nil {
		panic("migrations: a shape that cannot be printed: " + err.Error())
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:8])
}

// invariant: the steps are numbered from 1 with no gap, and every kept store is named by a step with the print of
// its shape now: a kept store no step names, or whose shape moved since the last step that names it, is refused.
// A store filled again by the program owes no step, since a reset empties it.
func Owed(stores []record.Store, chain []memory.Step) error {
	last := map[string]string{}
	for i, step := range chain {
		if step.Number != i+1 {
			return contract.Owed.Of("step " + strconv.Itoa(step.Number) + " is not numbered " + strconv.Itoa(i+1))
		}
		for store, print := range step.Shapes {
			last[store] = print
		}
	}
	for _, store := range stores {
		if store.Keeping != record.Kept {
			continue
		}
		now := Print(store.Document)
		switch named, ok := last[store.Name]; {
		case !ok:
			return contract.Owed.Of(store.Name + ": kept, and no step names it; its shape prints " + now)
		case named != now:
			return contract.Owed.Of(store.Name + ": its shape prints " + now + ", and the last step that names it says " + named)
		}
	}
	return nil
}
