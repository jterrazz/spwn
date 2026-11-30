package engine

import (
	"context"
	"io"
	"net"
	"slices"
	"strings"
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
	// value: the calls the command line answers in its own process, whether an engine answers or not.
	Alone []call.Handler
}

// invariant: every call the command line asks is answered by the engine, through its socket, under the declaration
// the program composed here, but the calls the program composed alone: they read what this process reads, its own
// terminal's search for a program among them, and are answered here by the same code, open or not. The list of every
// command and the help of one are the words of the machinery, said here. With nothing answering on the socket, any
// other call is `gateway.Closed`; the terminal never starts an engine.
func (s Socket) Ask(ctx context.Context, words []string, each func(gateway.Answer)) error {
	if len(words) > 0 && !slices.Contains(words, "--help") && s.alone(words) {
		program := command.Program{Name: s.Program.Name, Calls: s.Alone}
		return program.Answer(ctx, words, func(a command.Answer) {
			each(gateway.Answer{Call: a.Call, Document: a.Document, Words: a.Words})
		})
	}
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

// value: whether the words name a call answered alone, as the machinery names a call: its first two words, or one
// word that stands alone and is a call of the engine.
func (s Socket) alone(words []string) bool {
	named := slices.DeleteFunc(slices.Clone(words), func(word string) bool { return strings.HasPrefix(word, "--") })
	for _, handler := range s.Alone {
		name := handler.Meta().Name
		if len(named) >= 2 && name == named[0]+"."+named[1] || len(named) >= 1 && name == "engine."+named[0] {
			return true
		}
	}
	return false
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
