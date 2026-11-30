package command_test

import (
	"context"
	"errors"
	"fmt"
	"io"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

var deep = failure.Mode{Code: "specimen.deep", Type: failure.Failed, When: "the well is dry", Repair: "dig deeper"}

var drink = call.Bind(call.Declaration[greetInput, greeting]{
	Name:    "specimen.drink",
	Summary: "Drink from the well.",
	Example: "specimen drink ada",
	Errors:  []failure.Mode{deep},
}, func(_ context.Context, in greetInput) (greeting, error) {
	return greeting{}, deep.Because(in.Name, fmt.Errorf("asked twice: %w", nobody.Of("rain")))
})

var empty = call.Bind(call.Declaration[greetInput, greeting]{
	Name:    "specimen.empty",
	Summary: "Empty the well.",
	Example: "specimen empty ada --yes",
	Confirm: func(in greetInput) confirmation.Action {
		return confirmation.Action{Consequence: "the water of " + in.Name}
	},
}, func(_ context.Context, in greetInput) (greeting, error) {
	return greeting{Text: "emptied " + in.Name}, nil
})

var status = call.Bind(call.Declaration[struct{}, greeting]{
	Name:    "engine.status",
	Summary: "Say the state.",
	Example: "status",
}, func(context.Context, struct{}) (greeting, error) {
	return greeting{Text: "open"}, nil
})

// value: one end of a connection held in memory: what it writes the other end reads, and closing it ends both ways.
type end struct {
	in  *io.PipeReader
	out *io.PipeWriter
}

func (e end) Read(b []byte) (int, error)  { return e.in.Read(b) }
func (e end) Write(b []byte) (int, error) { return e.out.Write(b) }
func (e end) Close() error {
	_ = e.out.Close()
	return e.in.Close()
}

func pipe() (end, end) {
	toHere, fromThere := io.Pipe()
	toThere, fromHere := io.Pipe()
	return end{in: toHere, out: fromHere}, end{in: toThere, out: fromThere}
}

// value: the calls, asked of a program in another process: each connection served by `Serve` on the other end.
func across(handlers []call.Handler) []call.Handler {
	remote := make([]call.Handler, len(handlers))
	for i, handler := range handlers {
		remote[i] = command.Remote(handler.Meta(), func() (io.ReadWriteCloser, error) {
			here, there := pipe()
			go func() {
				defer there.Close()
				_ = command.Serve(context.Background(), there, handlers)
			}()
			return here, nil
		})
	}
	return remote
}

// value: what a face is handed of a command: its status, what it answered, its failure, and the codes of the
// failures that failure holds, one inside the other.
func handed(calls []call.Handler, args []string) string {
	program := command.Program{Name: "demo", Calls: calls}
	exit, answered, refused := program.Told(context.Background(), args)
	err := program.Answer(context.Background(), args, func(command.Answer) {})
	var codes []string
	for declared := (*failure.Error)(nil); errors.As(err, &declared); err = declared.Cause {
		codes = append(codes, string(declared.Mode.Code))
	}
	return fmt.Sprintf("%d %q %q %q", exit, answered, refused, codes)
}

// invariant: a call asked across the socket answers, exits and fails word for word as the same call answered in this
// process: its document, its declared failure with the failure its cause holds, the word given or not, its plan, each
// part of a follow, and a word that stands alone as a call of the engine.
func TestACallAnswersTheSameAcrossTheSocket(t *testing.T) {
	handlers := []call.Handler{greet, drink, empty, status, shred, tail}
	for _, args := range [][]string{
		{"specimen", "shred", "letter", "--plan"},
		{"specimen", "shred", "letter", "--yes"},
		{"specimen", "tail", "--follow"},
		{"specimen", "greet", "ada", "--voice", "!"},
		{"specimen", "greet", "ada", "--voice=!"},
		{"specimen", "greet", "ada", "-v", "!"},
		{"specimen", "greet", ""},
		{"specimen", "drink", "ada"},
		{"specimen", "empty", "ada"},
		{"specimen", "empty", "ada", "--yes"},
		{"status"},
	} {
		here, there := handed(handlers, args), handed(across(handlers), args)
		if here != there {
			t.Errorf("%q:\n here  %s\n there %s", args, here, there)
		}
	}
	if got, want := handed(handlers, []string{"specimen", "drink", "ada"}), `1 "" "specimen.deep: ada: asked twice: specimen.nobody: rain" ["specimen.deep" "specimen.nobody"]`; got != want {
		t.Errorf("the failure a cause holds:\n got  %s\n want %s", got, want)
	}
	if got, want := handed(handlers, []string{"status"}), `0 "{\"text\":\"open\",\"heard\":null}\n" "" []`; got != want {
		t.Errorf("a word that stands alone is not the call of the engine:\n got  %s\n want %s", got, want)
	}
}

var broken = call.Bind(call.Declaration[greetInput, greeting]{
	Name:    "specimen.break",
	Summary: "Break the well.",
	Example: "specimen break ada",
}, func(_ context.Context, in greetInput) (greeting, error) {
	var well map[string]int
	well[in.Name]++
	return greeting{}, nil
})

// invariant: a call that panics is answered as the failure `command.call-broke`, naming the call and never what the
// panic held, and the program that serves it serves the next call as before: the panic never reaches the process.
func TestACallThatPanicsIsAnsweredAndTheEngineStaysUp(t *testing.T) {
	handlers := across([]call.Handler{broken, status})
	exit, answered, refused := command.Program{Name: "demo", Calls: handlers}.Told(context.Background(), []string{"specimen", "break", "ada"})
	if exit != 1 || answered != "" || refused != "command.call-broke: specimen.break" {
		t.Errorf("a call that panics: exit %d, answered %q, refused %q", exit, answered, refused)
	}
	if got, want := handed(handlers, []string{"status"}), `0 "{\"text\":\"open\",\"heard\":null}\n" "" []`; got != want {
		t.Errorf("the call after a panic:\n got  %s\n want %s", got, want)
	}
}

// invariant: an engine that stops answering in the middle of a call is said as such, never as an answer.
func TestALostEngineIsSaid(t *testing.T) {
	lost := command.Remote(greet.Meta(), func() (io.ReadWriteCloser, error) {
		here, there := pipe()
		go func() {
			_, _ = there.Read(make([]byte, 1))
			_ = there.Close()
		}()
		return here, nil
	})
	_, err := lost.Invoke(context.Background(), nil, nil)
	var e *failure.Error
	if !errors.As(err, &e) || e.Mode.Code != command.Lost.Code {
		t.Fatalf("a lost engine answered %v", err)
	}
}
