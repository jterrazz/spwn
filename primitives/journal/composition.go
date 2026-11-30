package journal

import (
	"context"
	"time"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
	"spwn.sh/primitives/journal/contract"
	"spwn.sh/primitives/journal/internal/application"
)

// value: the store a program lists in its memory for the journal, and the closed lists of its wire.
var (
	Store  = contract.Lines
	Closed = contract.Closed
)

// value: the journal as a program holds it: its calls, and what it hands every act that ended.
type Journal struct {
	Calls []call.Handler
	// invariant: handed the name of the call and what it ended on, it keeps one line, made of declared words alone.
	Keep func(ctx context.Context, name string, err error) error
}

// invariant: the one place the journal meets its store; a program hands it the shelf of its memory and the clock it
// reads, and knows nothing else of it.
func Compose(shelf record.Shelf, now func() time.Time) Journal {
	journal := &application.Journal{Book: record.Open(contract.Lines, contract.Document, shelf), Now: now}
	return Journal{
		Calls: []call.Handler{call.Bind(contract.Show, journal.Show), call.Bind(contract.KeptOf, journal.Kept)},
		Keep:  journal.Keep,
	}
}
