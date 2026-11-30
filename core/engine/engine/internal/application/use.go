package application

import (
	"context"
	"encoding/json"
	"time"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/record"
)

// value: the store of the machine each terminal uses, one record per terminal that chose one: Spwn's state, which a
// reset never reaches.
var Chosen = record.Declare("use.chosen", record.Kept, contract.UsedDocument)

// value: the machine each terminal works on, kept in the memory of the engine, and the machines it is chosen among.
type Use struct {
	Book  record.Book[contract.Used]
	Fleet interface {
		Find(ctx context.Context, name string) error
	}
	Clock interface{ Now() time.Time }
}

func OpenUse(shelf record.Shelf) record.Book[contract.Used] {
	return record.Open(Chosen, contract.UsedDocument, shelf)
}

// value: the word `use` takes for the machine a terminal used before.
const back = "-"

// invariant: a terminal is known by the name its shell gives it, and one with none is refused before anything is
// read. Bare, `use` answers the machine the terminal uses, none when it chose none. A machine is chosen only once the
// machines find it, This Mac excepted, which `use` knows itself without asking them, so no other caller of the machines
// is answered for This Mac otherwise than before; `-` takes the one used before, which becomes the one before in
// turn; the choice is one record, written whole.
func (u Use) Use(ctx context.Context, in contract.UseInput) (contract.Used, error) {
	if in.Terminal == "" {
		return contract.Used{}, contract.NoTerminal.Of("")
	}
	kept, found, err := u.Book.Get(ctx, in.Terminal)
	if err != nil {
		return contract.Used{}, err
	}
	if in.Machine == "" {
		if !found {
			return contract.Used{Terminal: in.Terminal}, nil
		}
		return kept, nil
	}
	machine := in.Machine
	if machine == back {
		if !found {
			return contract.Used{}, contract.NoneBefore.Of(in.Terminal)
		}
		machine = kept.Before
	}
	if machine != extension.ThisMac {
		if err := u.Fleet.Find(ctx, machine); err != nil {
			return contract.Used{}, err
		}
	}
	prior := kept.Machine
	if !found {
		prior = extension.ThisMac
	}
	chosen := contract.Used{Terminal: in.Terminal, Machine: machine, Before: prior, Since: u.Clock.Now().UTC().Format(time.RFC3339)}
	document, err := json.Marshal(struct {
		Kind string `json:"kind"`
		contract.Used
	}{contract.UsedDocument.Kind, chosen})
	if err != nil {
		return contract.Used{}, err
	}
	if err := u.Book.Put(ctx, in.Terminal, document); err != nil {
		return contract.Used{}, err
	}
	return chosen, nil
}
