package books

import (
	"context"
	"encoding/json"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/record"
)

// value: a history as it is written: its kind first, as the memory judges it.
type written struct {
	Kind string `json:"kind"`
	contract.Kept
}

// invariant: a history is a store the program fills again by itself, so a reset empties it and its shape owes no
// step: the store is named `<part>.<history>`, keyed by machine, and read by the one line its `History` says.
func Store(name, says string) record.Store {
	return record.Declare(name, record.Refillable, contract.History(says))
}

// value: the histories of the program, each a book of the memory, opened on its shelf by the store it was declared
// with.
type Histories map[string]record.Book[contract.Kept]

// invariant: one history is opened on the shelf for each store, read by the description it was declared with.
func Open(stores []record.Store, shelf record.Shelf) Histories {
	opened := Histories{}
	for _, store := range stores {
		opened[store.Name] = record.Open(store, contract.History(store.Document.Describe().Says), shelf)
	}
	return opened
}

// invariant: the document is added last and the oldest forgotten past keeps, in one step of the memory.
func (h Histories) Append(ctx context.Context, history, machine string, document []byte, keeps int) error {
	return h[history].Amend(ctx, machine, func(current contract.Kept, _ bool) ([]byte, error) {
		documents := append(current.Documents, string(document))
		return json.Marshal(written{Kind: contract.HistoryKind, Kept: contract.Kept{Documents: documents[max(0, len(documents)-keeps):]}})
	})
}

func (h Histories) Read(ctx context.Context, history, machine string) ([][]byte, error) {
	kept, _, err := h[history].Get(ctx, machine)
	if err != nil {
		return nil, err
	}
	documents := make([][]byte, len(kept.Documents))
	for i, document := range kept.Documents {
		documents[i] = []byte(document)
	}
	return documents, nil
}
