package engine

import (
	"context"
	"io"
	"net"
	"slices"
	"time"

	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

// value: the engine as the command line reaches it: the program it composed, for the declaration of each call, and
// the socket the engine answers on.
type Socket struct {
	Program command.Program
	Path    string
}

// invariant: every call the command line asks is answered by the engine, through its socket, under the declaration
// the program composed here: nothing the command line runs answers a call itself. The list of every command and the
// help of one are the words of the machinery, said here. With nothing answering on the socket, a call it declares is
// `gateway.Closed`, and the terminal never starts an engine.
func (s Socket) Ask(ctx context.Context, words []string, each func(gateway.Answer)) error {
	if len(words) > 0 && !slices.Contains(words, "--help") && s.names(words) && !s.open() {
		return gateway.Closed
	}
	asked := make([]call.Handler, len(s.Program.Calls))
	for i, handler := range s.Program.Calls {
		asked[i] = command.Remote(handler.Meta(), s.dial)
	}
	program := command.Program{Name: s.Program.Name, Calls: asked, Excepted: s.Program.Excepted}
	return program.Answer(ctx, words, func(a command.Answer) {
		each(gateway.Answer{Call: a.Call, Document: a.Document, Words: a.Words})
	})
}

// value: what answers a command declared `closed` with no engine: the calls the program answers by itself, each
// recalled for one command and let go after it.
type Alone struct {
	Name     string
	Excepted map[string]string
	// value: every call of the program, which the words are routed by before anything is recalled, and the names of
	// the ones it recalls.
	Calls    []call.Handler
	Recalled []string
	Recall   func(ctx context.Context) (calls []call.Handler, done func(), err error)
	// value: the names of the calls of `Calls` that answer as they are, nothing recalled and no lock taken.
	Unheld []string
	// value: the names of the calls of `Calls` that answer on the memory the command line holds as the engine would,
	// its lock taken exclusive for one command, and that holding.
	Held []string
	Hold func(ctx context.Context) (done func(), err error)
}

// invariant: only the calls recalled, the ones of the program that answer unheld, and the ones it answers on the memory
// it holds, answer, under the declarations they carry, and what was recalled or held is let go once the command is
// answered; a command none of them answers is closed, as it is with no engine. The words are routed first by every
// call of the program, and a command that reaches none of them is closed before anything is recalled or held, so
// before the lock of the engine is taken; a call that answers unheld takes no lock either.
func (a Alone) Ask(ctx context.Context, words []string, each func(gateway.Answer)) error {
	named, found := command.Program{Name: a.Name, Calls: a.Calls, Excepted: a.Excepted}.Named(words)
	calls := a.Calls
	switch {
	case found && slices.Contains(a.Unheld, named):
	case found && slices.Contains(a.Held, named) && a.Hold != nil:
		done, err := a.Hold(ctx)
		if err != nil {
			return err
		}
		defer done()
	case found && slices.Contains(a.Recalled, named):
		recalled, done, err := a.Recall(ctx)
		if err != nil {
			return err
		}
		defer done()
		calls = recalled
	default:
		return gateway.Closed
	}
	program := command.Program{Name: a.Name, Calls: calls, Excepted: a.Excepted}
	err := program.Answer(ctx, words, func(answer command.Answer) {
		each(gateway.Answer{Call: answer.Call, Document: answer.Document, Words: answer.Words})
	})
	if err != nil && failure.From(err).Mode.Code == command.Unknown.Code {
		return gateway.Closed
	}
	return err
}

// value: whether the words name a call the program declares: the command line knows it from its own table, so a command
// no call answers is unknown whether the engine is open or not.
func (s Socket) names(words []string) bool {
	_, found := s.Program.Named(words)
	return found
}

func (s Socket) open() bool {
	if s.Path == "" {
		return false
	}
	conn, err := net.DialTimeout("unix", s.Path, time.Second)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

func (s Socket) dial() (io.ReadWriteCloser, error) {
	return net.Dial("unix", s.Path)
}
