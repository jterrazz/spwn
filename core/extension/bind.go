package extension

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io/fs"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
)

// invariant: a handler reads a document and the machine it is called for, and answers a document.
func Bind[In, Out any](declared Declaration[In, Out], run func(context.Context, Machine, In) (Out, error)) Call {
	return func(machine Machine) Handler {
		return call.Bind(declared, func(ctx context.Context, in In) (Out, error) { return run(ctx, machine, in) })
	}
}

// value: the section of the configuration an extension declares, by its shape: one field per key, with its `json`
// name, its `help`, its `default`, and whether it is a `secret`. The core names the section after the extension.
func Configured[Shape any](summary string) Section {
	return configuration.Declare[Shape]("", summary)
}

// value: the configuration of the extension a handler is called for, in the shape that declared it.
func ConfigurationOf[Shape any](machine Machine) Shape {
	return configuration.Read[Shape](machine.Configuration())
}

// invariant: a wanted document that is not the key's own is refused before the plan is asked.
func KeyOf[Wanted any](name string, plan func(context.Context, Machine, Wanted) ([]Step, error)) Key {
	return Key{Name: name, Plan: func(ctx context.Context, machine Machine, raw json.RawMessage) ([]Step, error) {
		var wanted Wanted
		if err := strict(raw, &wanted); err != nil {
			return nil, err
		}
		return plan(ctx, machine, wanted)
	}, Accepts: func(raw json.RawMessage) error {
		var wanted Wanted
		return strict(raw, &wanted)
	}}
}

// value: the same key, which also takes back what the document it last applied listed and the wanted one no longer
// does; each document is the zero one when there is none.
func RemovingOf[Wanted any](k Key, remove func(ctx context.Context, machine Machine, wanted, applied Wanted) ([]Step, error)) Key {
	k.Remove = func(ctx context.Context, machine Machine, rawWanted, rawApplied json.RawMessage) ([]Step, error) {
		var wanted, applied Wanted
		for _, read := range []struct {
			raw  json.RawMessage
			into *Wanted
		}{{rawWanted, &wanted}, {rawApplied, &applied}} {
			if len(read.raw) == 0 || string(read.raw) == "null" {
				continue
			}
			if err := strict(read.raw, read.into); err != nil {
				return nil, err
			}
		}
		return remove(ctx, machine, wanted, applied)
	}
	return k
}

// value: the same key, planned in another part of a machine's life.
func (k Key) In(phase Phase) Key {
	k.Phase = phase
	return k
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

// invariant: a document is remembered in the shape its history is read back in.
func Remember[Document any](ctx context.Context, machine Machine, history string, document Document) error {
	raw, err := json.Marshal(document)
	if err != nil {
		return err
	}
	return machine.Remember(ctx, history, raw)
}

func HistoryOf[Document any](ctx context.Context, machine Machine, history string) ([]Document, error) {
	kept, err := machine.History(ctx, history)
	if err != nil {
		return nil, err
	}
	documents := make([]Document, len(kept))
	for i, raw := range kept {
		if err := strict(raw, &documents[i]); err != nil {
			return nil, fmt.Errorf("%s: %w", history, err)
		}
	}
	return documents, nil
}

func strict(raw json.RawMessage, into any) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	return decoder.Decode(into)
}
