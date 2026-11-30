package gateway

import (
	"context"
	"time"
)

// value: what one terminal chose with `use`: the machine its later commands run on, empty for This Mac, the one it
// used before, empty for This Mac, and when it chose.
type Choice struct {
	Machine string    `json:"machine,omitempty"`
	Before  string    `json:"before,omitempty"`
	Since   time.Time `json:"since,omitzero"`
}

// value: where the command line keeps the choice of each terminal, by the name of the terminal, which no engine
// reads: it is the state of that terminal, and is read and written with Spwn closed.
type Uses interface {
	Read(ctx context.Context, terminal string) (choice Choice, found bool, err error)
	// invariant: the choice is kept whole, or left as it was; a choice of This Mac with none before is no choice,
	// and is taken away. The choices of terminals whose session is gone are taken away with it.
	Write(ctx context.Context, terminal string, choice Choice) error
}
