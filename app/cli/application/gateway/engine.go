package gateway

import (
	"context"
	"errors"
)

// value: one answer the engine gave a command: the document a call answered, under the name of that call; or the
// words of the machinery, the help of a command or the list of every command, which no call answers.
type Answer struct {
	Call     string
	Document any
	Words    string
	// value: the machine the command line named for the command, by `--on` or by `use`; empty when it named none.
	Machine string
}

// value: what the engine answers when it is not there to answer: the program is closed.
var Closed = errors.New("closed")

// value: the engine, as the command line asks it: the words typed, each answer handed back as it comes, a watch once
// per change, then the failure the call refused with, or Closed.
type Engine interface {
	Ask(ctx context.Context, words []string, each func(Answer)) error
}
