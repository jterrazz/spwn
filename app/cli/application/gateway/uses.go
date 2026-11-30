package gateway

import (
	"context"

	life "spwn.sh/core/engine/engine/contract"
)

// value: where the command line keeps the choice of each terminal, by the name of the terminal, which no engine
// reads: it is the state of that terminal, and is read and written with Spwn closed. A rename of a machine rewrites
// the choices that name it, and keeps the ones it could not rewrite by their old name.
type Uses interface {
	Read(ctx context.Context, terminal string) (choice life.Choice, found bool, err error)
	// invariant: the choice is kept whole, or left as it was; a choice of This Mac with none before is no choice,
	// and is taken away. The choices of terminals whose session is gone are taken away with it.
	Write(ctx context.Context, terminal string, choice life.Choice) error
	// value: the name a machine was renamed to while a choice that names it could not be rewritten; none when no
	// rename of it was kept.
	Renamed(ctx context.Context, machine string) (now string, renamed bool, err error)
}
