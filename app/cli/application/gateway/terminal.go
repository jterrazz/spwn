package gateway

import (
	"context"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: a command a person may type, by its words, and the flags it takes, which `completion` completes.
type Typed struct {
	Words string
	Flags []string
}

// value: a refusal the command line answers by asking the person at this terminal one input of the call that
// refused, then asking the call again with it: the call, the mode it refused with, and the input, by its name.
type Question struct {
	Call    string
	Refused failure.Mode
	Input   string
}

// value: the scripts that make Tab complete the commands in a shell, by the name of the shell.
type Shells interface {
	// invariant: a shell no script is written for is none, and nothing is printed for it.
	Script(shell string) (script string, found bool)
}

// value: the person at this terminal, when one is there: whether one is, a value of a call asked of them, and a file
// of theirs opened in their editor until they close it.
type Seat interface {
	// invariant: a person is here when the standard input is a terminal and a person reads both streams the command
	// line writes, by the one detection of who reads.
	Here() bool
	// invariant: the input is asked by its own help, on the stream of refusals, so the question never mixes with an
	// answer; what is typed is the line, its spaces cut, empty when nothing was.
	Ask(in call.Input) (string, error)
	// invariant: the editor runs at this terminal, on the file alone, and the command line waits until it is
	// closed; its exit status is the answer, and an error is an editor that could not run.
	Edit(ctx context.Context, editor, file string) (exit int, err error)
	// value: a program run at this terminal by its path, with its words as they are, and the status it ended with.
	Session(ctx context.Context, program string, args []string) (exit int, err error)
}
