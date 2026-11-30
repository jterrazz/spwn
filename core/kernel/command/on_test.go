package command_test

import (
	"context"
	"encoding/json"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

// value: a call answered on a machine, as the core gives one: its first input is the machine `--on` names, and it
// answers the document it was asked with.
type onMachine struct{}

func (onMachine) Meta() call.Meta {
	return call.Meta{Name: "specimen.read", Summary: "Read.", Example: "specimen read --on dev", Inputs: []call.Input{
		{Name: "machine", On: true, Help: "the machine it acts on"},
		{Name: "key", Argument: true, Optional: true, Help: "one key"},
	}}
}

func (onMachine) Invoke(_ context.Context, raw json.RawMessage, _ func(any)) (any, error) {
	return json.RawMessage(raw), nil
}

// invariant: a call that acts on a machine reads it from `--on`, never from a word, and is asked with none when it is
// left out; a command that acts on no machine refuses `--on` as a flag it does not read.
func TestTheMachineACommandActsOnIsNamedByOn(t *testing.T) {
	program := command.Program{Name: "demo", Calls: []call.Handler{onMachine{}, greet}}
	for _, c := range []struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		{[]string{"specimen", "read", "--on", "dev"}, 0, `{"machine":"dev"}` + "\n", ""},
		{[]string{"specimen", "read", "colour", "--on=dev"}, 0, `{"key":"colour","machine":"dev"}` + "\n", ""},
		{[]string{"specimen", "read"}, 0, `{}` + "\n", ""},
		{[]string{"specimen", "read", "dev", "colour"}, 2, "", "command.bad-usage: demo specimen read [<key>] [--on <machine>] [--json]"},
		{[]string{"specimen", "greet", "ada", "--on", "dev"}, 2, "", "command.bad-usage: demo specimen greet <name> [--voice <voice>] [--json]"},
	} {
		exit, answered, refused := program.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%v: exit %d, answered %q, refused %q", c.args, exit, answered, refused)
		}
	}
	for _, c := range []struct {
		args        []string
		acts, given bool
	}{
		{[]string{"specimen", "read"}, true, false},
		{[]string{"specimen", "read", "--on", "dev"}, true, true},
		{[]string{"specimen", "greet", "ada"}, false, false},
		{[]string{"specimen", "shout"}, false, false},
	} {
		if acts, given := program.On(c.args); acts != c.acts || given != c.given {
			t.Errorf("%v: acts %v given %v", c.args, acts, given)
		}
	}
	if said := command.Help("demo", onMachine{}.Meta()); said != "demo specimen read [<key>] [--on <machine>] [--json]\n\nRead.\n\nInputs\n  --on <machine>: the machine it acts on\n  <key>: one key\n\nExample\n  demo specimen read --on dev\n\nErrors\n" {
		t.Errorf("help: %q", said)
	}
}
