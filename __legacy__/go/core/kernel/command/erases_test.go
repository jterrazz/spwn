package command_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

type tidyInput struct {
	Name   string `json:"name" call:"argument" help:"what is tidied"`
	Remove string `json:"remove" call:"switch" help:"also erase what is no longer listed"`
}

var tidy = call.Bind(call.Declaration[tidyInput, tidyInput]{
	Name:    "specimen.tidy",
	Summary: "Tidy something, and erase what it no longer lists when asked.",
	Example: "specimen tidy letter --on dev --yes",
	Confirm: func(in tidyInput) confirmation.Action {
		return confirmation.Action{Consequence: in.Name + " is tidied"}
	},
	Erases: "remove",
}, func(_ context.Context, in tidyInput) (tidyInput, error) {
	return in, nil
})

// value: the call as the core hands it on a machine, with the machine it acts on as its first input.
type machined struct{ call.Handler }

func (h machined) Meta() call.Meta {
	meta := h.Handler.Meta()
	meta.Inputs = append([]call.Input{{Name: "machine", On: true, Help: "the machine"}}, meta.Inputs...)
	return meta
}

func (h machined) Invoke(ctx context.Context, raw json.RawMessage, each func(any)) (any, error) {
	var fields map[string]any
	_ = json.Unmarshal(raw, &fields)
	delete(fields, "machine")
	stripped, _ := json.Marshal(fields)
	return h.Handler.Invoke(ctx, stripped, each)
}

// invariant: a call confirmed by `--yes` whose erasing switch is given is confirmed by the name of the machine it acts
// on typed again after `--confirm`, and by nothing else: a yes alone erases nothing, and neither does a yes sent
// through the wire. Without the switch, the call is confirmed by `--yes` and takes no `--confirm`.
func TestAnErasingSwitchAsksTheMachinesNameTypedAgain(t *testing.T) {
	usage := "command.bad-usage: demo specimen tidy <name> [--on <machine>] [--remove] [--yes | --remove --confirm <machine>] [--json]"
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"without the switch, a yes":         {[]string{"specimen", "tidy", "letter", "--on", "dev", "--yes"}, 0, `{"name":"letter","remove":""}` + "\n", ""},
		"without the switch, no word":       {[]string{"specimen", "tidy", "letter", "--on", "dev"}, 2, "", "confirmation.needed: letter is tidied"},
		"without the switch, a name typed":  {[]string{"specimen", "tidy", "letter", "--on", "dev", "--confirm", "dev"}, 2, "", usage},
		"the switch and a yes alone":        {[]string{"specimen", "tidy", "letter", "--on", "dev", "--remove", "--yes"}, 2, "", usage},
		"the switch and no word":            {[]string{"specimen", "tidy", "letter", "--on", "dev", "--remove"}, 2, "", "confirmation.name-needed: letter is tidied"},
		"the switch and the machine typed":  {[]string{"specimen", "tidy", "letter", "--on", "dev", "--remove", "--confirm", "dev"}, 0, `{"name":"letter","remove":"true"}` + "\n", ""},
		"the switch and another name typed": {[]string{"specimen", "tidy", "letter", "--on", "dev", "--remove", "--confirm", "lab"}, 2, "", "confirmation.mismatch: lab"},
		"the switch and the thing typed":    {[]string{"specimen", "tidy", "letter", "--on", "dev", "--remove", "--confirm", "letter"}, 2, "", "confirmation.mismatch: letter"},
		"on This Mac, a name typed":         {[]string{"specimen", "tidy", "letter", "--remove", "--confirm", "macbook"}, 2, "", "confirmation.name-needed: letter is tidied"},
	}
	program := command.Program{Name: "demo", Calls: []call.Handler{machined{tidy}}}
	for name, c := range cases {
		exit, answered, refused := program.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
	if _, err := tidy.Invoke(confirmation.Given(context.Background()), json.RawMessage(`{"name":"letter","remove":"true"}`), nil); err == nil || !strings.HasPrefix(err.Error(), "confirmation.name-needed") {
		t.Errorf("a yes handed by another surface erased: %v", err)
	}
	if _, err := tidy.Invoke(confirmation.Named(context.Background(), "dev"), json.RawMessage(`{"name":"letter","remove":"true"}`), nil); err != nil {
		t.Errorf("the name typed again did not confirm the erasing switch: %v", err)
	}
	if help := command.Help("demo", machined{tidy}.Meta()); !strings.Contains(help, "--confirm: with --remove, type <machine> again") {
		t.Errorf("the help does not say how the erasing switch is confirmed:\n%s", help)
	}
	for name, bind := range map[string]func(){
		"a switch it does not take": func() {
			call.Bind(call.Declaration[tidyInput, tidyInput]{Name: "specimen.tidy", Confirm: func(tidyInput) confirmation.Action { return confirmation.Action{} }, Erases: "purge"}, func(_ context.Context, in tidyInput) (tidyInput, error) { return in, nil })
		},
		"an argument, not a switch": func() {
			call.Bind(call.Declaration[tidyInput, tidyInput]{Name: "specimen.tidy", Confirm: func(tidyInput) confirmation.Action { return confirmation.Action{} }, Erases: "name"}, func(_ context.Context, in tidyInput) (tidyInput, error) { return in, nil })
		},
		"a call that asks no word": func() {
			call.Bind(call.Declaration[tidyInput, tidyInput]{Name: "specimen.tidy", Erases: "remove"}, func(_ context.Context, in tidyInput) (tidyInput, error) { return in, nil })
		},
	} {
		func() {
			defer func() {
				if recover() == nil {
					t.Errorf("%s was bound", name)
				}
			}()
			bind()
		}()
	}
}
