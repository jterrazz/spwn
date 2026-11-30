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
	// value: the calls that answer with no engine, `memory.dump` alone, on the memory read in the folder its reader
	// holds by a descriptor, or on nothing when the folder is not there, which is -1.
	Recall func(ctx context.Context, folder int) (calls []call.Handler, closed func() error, err error)
	// value: the names of the calls `Recall` answers, known before anything is read.
	Recalled []string
}

// invariant: every process of the program composes the memory, and none writes it but the one that holds the engine's
// folder and its lock exclusive: the engine, or with no engine the command line for the one command it holds them
// for. Until it is opened each call is refused as closed. With no engine, the command line reads it alone, holding
// that lock shared, and answers its dump.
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
		Recall: func(ctx context.Context, folder int) ([]call.Handler, func() error, error) {
			read := application.Memory{Stores: given.Stores, Shelf: application.Nothing{}}
			closed := func() error { return nil }
			if folder >= 0 {
				shelf, found, err := sqlite.Read(ctx, folder, given.Chain)
				if err != nil {
					return nil, nil, err
				}
				if found {
					read.Shelf, closed = shelf, shelf.Close
				}
			}
			return []call.Handler{call.Bind(contract.Print, read.Dump)}, closed, nil
		},
		Recalled: []string{contract.Print.Name},
	}
}
