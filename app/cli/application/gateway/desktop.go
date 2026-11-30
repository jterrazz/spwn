package gateway

import "context"

// value: Spwn Next, as the command line asks it to start: it starts the engine, and the command line never does.
type Desktop interface {
	// invariant: it returns once the app was asked to start, its window shown unless in the background; what kept it
	// from starting is the error, in the words of what refused it.
	Open(ctx context.Context, background bool) error
}
