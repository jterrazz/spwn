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
)

// value: the engine as the command line reaches it: the program it composed, for the declaration of each call, and
// the socket the engine answers on.
type Socket struct {
	Program command.Program
	Path    string
}

// invariant: every call the command line asks is answered by the engine, through its socket, under the declaration
// the program composed here: nothing the command line runs answers a call itself. The list of every command and the
// help of one are the words of the machinery, said here. With nothing answering on the socket, a call is
// `gateway.Closed`, and the terminal never starts an engine.
func (s Socket) Ask(ctx context.Context, words []string, each func(gateway.Answer)) error {
	if len(words) > 0 && !slices.Contains(words, "--help") && !s.open() {
		return gateway.Closed
	}
	asked := make([]call.Handler, len(s.Program.Calls))
	for i, handler := range s.Program.Calls {
		asked[i] = command.Remote(handler.Meta(), s.dial)
	}
	program := command.Program{Name: s.Program.Name, Calls: asked}
	return program.Answer(ctx, words, func(a command.Answer) {
		each(gateway.Answer{Call: a.Call, Document: a.Document, Words: a.Words})
	})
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
