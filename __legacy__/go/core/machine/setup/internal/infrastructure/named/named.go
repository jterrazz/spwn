package named

import (
	"context"
	"encoding/json"

	"spwn.sh/core/kernel/record"
	"spwn.sh/core/machine/setup/contract"
)

// value: the store of the name of this Mac, one record under the key `this-mac`; a reset never reaches it.
var Store = record.Declare("setup.name", record.Kept, contract.NamedDocument)

const key = "this-mac"

// value: the name of this Mac in the memory of the engine.
type Book struct {
	Book record.Book[contract.Named]
}

func Open(shelf record.Shelf) Book {
	return Book{Book: record.Open(Store, contract.NamedDocument, shelf)}
}

func (b Book) Get(ctx context.Context) (string, bool, error) {
	kept, found, err := b.Book.Get(ctx, key)
	return kept.Name, found, err
}

func (b Book) Keep(ctx context.Context, name string) error {
	document, err := json.Marshal(map[string]any{"kind": contract.NamedDocument.Kind, "name": name})
	if err != nil {
		return err
	}
	return b.Book.Put(ctx, key, document)
}
