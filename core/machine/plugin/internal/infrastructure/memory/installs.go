package memory

import (
	"context"
	"encoding/json"
	"strings"

	"spwn.sh/core/kernel/record"
	"spwn.sh/core/machine/plugin/contract"
)

// value: the install records, one document of the engine's memory each, keyed `<plugin> on <machine>`: a Library
// name holds no space, so the first ` on ` parts the key.
type Installs struct {
	Book record.Book[contract.Install]
}

const on = " on "

func key(machine, plugin string) string { return plugin + on + machine }

// invariant: every record of the machine, the damaged ones named by their key, which a listing of the book skips.
func (i Installs) Of(ctx context.Context, machine string) ([]contract.Install, []string, error) {
	entries, damaged, err := i.Book.List(ctx)
	if err != nil {
		return nil, nil, err
	}
	var records []contract.Install
	for _, entry := range entries {
		if entry.Document.Machine == machine {
			records = append(records, entry.Document)
		}
	}
	var ours []string
	for _, broken := range damaged {
		if _, of, _ := strings.Cut(broken, on); of == machine {
			ours = append(ours, broken)
		}
	}
	return records, ours, nil
}

// invariant: a record is judged whole, then written in one step over the one it replaces: the memory's write is
// atomic, so what a reader finds is the old record or the new one, never part of either.
func (i Installs) Put(ctx context.Context, install contract.Install) error {
	document, err := json.Marshal(struct {
		Kind string `json:"kind"`
		contract.Install
	}{Kind: contract.InstallDocument.Kind, Install: install})
	if err != nil {
		return err
	}
	return i.Book.Put(ctx, key(install.Machine, install.Plugin), document)
}

func (i Installs) Forget(ctx context.Context, machine, plugin string) error {
	return i.Book.Delete(ctx, key(machine, plugin))
}

// invariant: a machine renamed takes every record of its installs, each under the key of its plugin on the new name,
// the machine its document names rewritten; a record damaged past reading moves by its key alone, its bytes as they
// were, so a machine that takes the old name later inherits none of them.
func Carried(store string) record.Carry {
	return func(from, to string) record.Move {
		return record.Move{Store: store, Row: func(kept string, document []byte) (string, []byte, bool, error) {
			plugin, machine, found := strings.Cut(kept, on)
			if !found || machine != from {
				return kept, document, false, nil
			}
			var fields map[string]json.RawMessage
			if json.Unmarshal(document, &fields) != nil {
				return key(to, plugin), document, true, nil
			}
			named, err := json.Marshal(to)
			if err != nil {
				return "", nil, false, err
			}
			fields["machine"] = named
			next, err := json.Marshal(fields)
			return key(to, plugin), next, true, err
		}}
	}
}
