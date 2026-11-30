package engine

import (
	"context"

	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/core/kernel/command"
)

// invariant: while the engine is no process of its own, the command line holds the composed program and asks it
// here; the day the engine listens on its socket, this adapter is the one that dials it, and answers
// `gateway.Closed` when nothing does.
type Local struct {
	Program command.Program
}

func (l Local) Ask(ctx context.Context, words []string, each func(gateway.Answer)) error {
	return l.Program.Answer(ctx, words, func(a command.Answer) {
		each(gateway.Answer{Call: a.Call, Document: a.Document, Words: a.Words})
	})
}
