package memory

import (
	"context"

	"spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/memory/internal/application"
	"spwn.sh/core/engine/memory/internal/infrastructure/sqlite"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
)

// value: what the engine hands the memory: every store a brick declared, and the chain of steps the file runs.
type Given struct {
	Stores []record.Store
	Chain  []contract.Step
}

// value: the memory as the engine holds it: its calls, the shelf the books of the bricks are opened on, and its
// opening, in the folder the engine holds by a descriptor, which answers what closes it.
type Memory struct {
	Calls []call.Handler
	Shelf record.Shelf
	Open  func(ctx context.Context, folder int) (closed func() error, err error)
}

// invariant: every process of the program composes the memory, and none opens it but the engine, once it holds its
// folder and its lock: until then each call is refused as closed, and the command line never opens the file.
func Compose(given Given) Memory {
	held := &application.Held{}
	memory := application.Memory{Stores: given.Stores, Shelf: held}
	return Memory{
		Calls: []call.Handler{call.Bind(contract.Print, memory.Dump), call.Bind(contract.Empty, memory.Reset)},
		Shelf: held,
		Open: func(ctx context.Context, folder int) (func() error, error) {
			shelf, err := sqlite.Open(ctx, folder, given.Chain)
			if err != nil {
				return nil, err
			}
			held.Hold(shelf)
			return func() error {
				held.Hold(nil)
				return shelf.Close()
			}, nil
		},
	}
}
