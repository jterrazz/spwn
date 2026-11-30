package extension

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"slices"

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

// value: the same key, which also takes back, by name, the items the document it last applied listed and the wanted
// one no longer does: items names what a document lists, remove answers the steps for the items it is handed.
func RemovingOf[Wanted any](k Key, items func(Wanted) []string, remove func(ctx context.Context, machine Machine, items []string) ([]Removal, error)) Key {
	k.Items = func(raw json.RawMessage) ([]string, error) {
		var document Wanted
		if err := strict(raw, &document); err != nil {
			return nil, err
		}
		return items(document), nil
	}
	k.Remove = remove
	return k
}

// value: a key whose owner carries out its own steps: items names what a document lists, and prepare answers one plan
// for the wanted document, nil when the file no longer holds the key, and the items to take back. Its plan is the
// steps prepare answers for the wanted document alone, so `diff` and a validation read it as any other key.
func PreparedOf[Wanted any](name string, items func(Wanted) []string, prepare func(ctx context.Context, machine Machine, wanted *Wanted, gone []string) (Prepared, error)) Key {
	read := func(raw json.RawMessage) (*Wanted, error) {
		if len(raw) == 0 || string(raw) == "null" {
			return nil, nil
		}
		var wanted Wanted
		if err := strict(raw, &wanted); err != nil {
			return nil, err
		}
		return &wanted, nil
	}
	k := Key{Name: name, Accepts: func(raw json.RawMessage) error {
		_, err := read(raw)
		return err
	}}
	k.Prepare = func(ctx context.Context, machine Machine, raw json.RawMessage, gone []string) (Prepared, error) {
		wanted, err := read(raw)
		if err != nil {
			return Prepared{}, err
		}
		return prepare(ctx, machine, wanted, gone)
	}
	k.Plan = func(ctx context.Context, machine Machine, raw json.RawMessage) ([]Step, error) {
		prepared, err := k.Prepare(ctx, machine, raw, nil)
		return prepared.Steps, err
	}
	k.Items = func(raw json.RawMessage) ([]string, error) {
		wanted, err := read(raw)
		if err != nil || wanted == nil {
			return nil, err
		}
		return items(*wanted), nil
	}
	return k
}

// value: the same key, planned in another part of a machine's life.
func (k Key) In(phase Phase) Key {
	k.Phase = phase
	return k
}

// value: the same key, whose steps wait on the steps of the keys named.
func (k Key) After(keys ...string) Key {
	k.Waits = append(slices.Clone(k.Waits), keys...)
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
