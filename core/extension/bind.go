package extension

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io/fs"

	"spwn.sh/core/kernel/call"
)

// invariant: a handler reads a document and the machine it is called for, and answers a document.
func Bind[In, Out any](declared Declaration[In, Out], run func(context.Context, Machine, In) (Out, error)) Call {
	return func(machine Machine) Handler {
		return call.Bind(declared, func(ctx context.Context, in In) (Out, error) { return run(ctx, machine, in) })
	}
}

// invariant: a wanted document that is not the key's own is refused before the plan is asked.
func KeyOf[Wanted any](name string, plan func(context.Context, Machine, Wanted) ([]Step, error)) Key {
	return Key{Name: name, Plan: func(ctx context.Context, machine Machine, raw json.RawMessage) ([]Step, error) {
		var wanted Wanted
		if err := strict(raw, &wanted); err != nil {
			return nil, err
		}
		return plan(ctx, machine, wanted)
	}}
}

func KindOf[Document any](name string, shipped fs.FS) Kind {
	return Kind{Name: name, Shipped: shipped, Accepts: func(raw json.RawMessage) error {
		var document Document
		return strict(raw, &document)
	}}
}

func EntriesOf[Document any](ctx context.Context, machine Machine, kind string) ([]Document, error) {
	entries, err := machine.Entries(ctx, kind)
	if err != nil {
		return nil, err
	}
	documents := make([]Document, len(entries))
	for i, entry := range entries {
		if err := strict(entry.Document, &documents[i]); err != nil {
			return nil, fmt.Errorf("%s: %w", entry.Name, err)
		}
	}
	return documents, nil
}

func strict(raw json.RawMessage, into any) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	return decoder.Decode(into)
}
