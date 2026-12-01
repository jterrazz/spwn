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

var erase = call.Bind(call.Declaration[burnInput, burnt]{
	Name:    "specimen.erase",
	Summary: "Erase something, once its name is typed again.",
	Example: "specimen erase letter --confirm letter",
	Confirm: func(in burnInput) confirmation.Action {
		return confirmation.Action{Consequence: in.Name + " and what it held"}
	},
	Names: "name",
}, func(_ context.Context, in burnInput) (burnt, error) {
	return burnt(in), nil
})

type lookInput struct {
	Name string `json:"name" call:"argument,optional" help:"what is looked at; everything when none is named"`
}

var look = call.Bind(call.Declaration[lookInput, lookInput]{
	Name:    "specimen.look",
	Summary: "Look at one thing, or at everything.",
	Example: "specimen look letter",
}, func(_ context.Context, in lookInput) (lookInput, error) {
	return in, nil
})

// invariant: a call that destroys what one name says is confirmed by that name typed again after `--confirm`, and by
// nothing else; a call confirmed by `--yes` takes no `--confirm`.
func TestANamedCallIsConfirmedByItsNameTypedAgain(t *testing.T) {
	usage := "command.bad-usage: demo specimen erase <name> [--confirm <name>] [--json]"
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"without the name, the loss is listed": {[]string{"specimen", "erase", "letter"}, 2, "", "confirmation.name-needed: letter and what it held"},
		"the name typed again":                 {[]string{"specimen", "erase", "letter", "--confirm", "letter"}, 0, `{"name":"letter"}` + "\n", ""},
		"the name typed before the argument":   {[]string{"specimen", "erase", "--confirm=letter", "letter"}, 0, `{"name":"letter"}` + "\n", ""},
		"another name typed":                   {[]string{"specimen", "erase", "letter", "--confirm", "parcel"}, 2, "", "confirmation.mismatch: parcel"},
		"an empty name typed":                  {[]string{"specimen", "erase", "letter", "--confirm="}, 2, "", "confirmation.mismatch"},
		"the yes of another call":              {[]string{"specimen", "erase", "letter", "--yes"}, 2, "", usage},
		"no name after --confirm":              {[]string{"specimen", "erase", "letter", "--confirm"}, 2, "", "command.bad-usage: specimen erase letter --confirm"},
		"a name for a call confirmed by yes":   {[]string{"specimen", "burn", "letter", "--confirm", "letter"}, 2, "", "command.bad-usage: demo specimen burn <name> [--yes] [--json]"},
	}
	for name, c := range cases {
		exit, answered, refused := command.Program{Name: "demo", Calls: []call.Handler{erase, burn}}.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
	if help := command.Help("demo", erase.Meta()); !strings.Contains(help, "  --confirm: type <name> again to confirm what the call destroys") {
		t.Errorf("the help does not say how the name confirms:\n%s", help)
	}
}

var wipe = call.Bind(call.Declaration[struct{}, greeting]{
	Name:    "specimen.wipe",
	Summary: "Wipe everything, once the word is typed again.",
	Example: "specimen wipe --confirm wipe",
	Confirm: func(struct{}) confirmation.Action {
		return confirmation.Action{Consequence: "everything"}
	},
	Word: "wipe",
}, func(context.Context, struct{}) (greeting, error) {
	return greeting{Text: "wiped"}, nil
})

// invariant: a call that destroys what no argument names is confirmed by the word it declares typed after
// `--confirm`, the same in this process and across the socket, and by nothing else.
func TestACallWithNoArgumentIsConfirmedByItsWordTypedAgain(t *testing.T) {
	usage := "command.bad-usage: demo specimen wipe [--confirm wipe] [--json]"
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"its word typed":  {[]string{"specimen", "wipe", "--confirm", "wipe"}, 0, `{"text":"wiped","heard":null}` + "\n", ""},
		"no word":         {[]string{"specimen", "wipe"}, 2, "", "confirmation.word-needed: wipe: everything"},
		"another word":    {[]string{"specimen", "wipe", "--confirm", "clean"}, 2, "", "confirmation.mismatch: clean"},
		"a yes":           {[]string{"specimen", "wipe", "--yes"}, 2, "", usage},
		"the word, empty": {[]string{"specimen", "wipe", "--confirm="}, 2, "", "confirmation.mismatch"},
	}
	for _, calls := range [][]call.Handler{{wipe}, across([]call.Handler{wipe})} {
		for name, c := range cases {
			exit, answered, refused := command.Program{Name: "demo", Calls: calls}.Told(context.Background(), c.args)
			if exit != c.exit || answered != c.answered || refused != c.refused {
				t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
			}
		}
	}
	err := command.Program{Name: "demo", Calls: across([]call.Handler{wipe})}.Answer(context.Background(), []string{"specimen", "wipe"}, func(command.Answer) {})
	if said := failure.From(err); said.Subject != "wipe: everything" || !strings.Contains(said.Mode.Repair, "--confirm and the word its usage writes") {
		t.Errorf("no word, the refusal says %q, %q", said.Subject, said.Mode.Repair)
	}
	if help := command.Help("demo", wipe.Meta()); !strings.Contains(help, "  --confirm: type wipe again to confirm what the call destroys") {
		t.Errorf("the help does not say how the word confirms:\n%s", help)
	}
	confirm := func(struct{}) confirmation.Action { return confirmation.Action{} }
	for name, bind := range map[string]func(){
		"a word for a call that destroys nothing": func() {
			call.Bind(call.Declaration[struct{}, greeting]{Name: "specimen.wipe", Word: "wipe"}, func(context.Context, struct{}) (greeting, error) { return greeting{}, nil })
		},
		"a word that is two": func() {
			call.Bind(call.Declaration[struct{}, greeting]{Name: "specimen.wipe", Confirm: confirm, Word: "wipe all"}, func(context.Context, struct{}) (greeting, error) { return greeting{}, nil })
		},
		"a word and a name": func() {
			call.Bind(call.Declaration[burnInput, burnt]{Name: "specimen.erase", Confirm: func(burnInput) confirmation.Action { return confirmation.Action{} }, Names: "name", Word: "erase"}, func(_ context.Context, in burnInput) (burnt, error) { return burnt(in), nil })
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

// invariant: a yes handed by any surface never gives the word of a call whose word is a name or a word typed: only a
// name matched does.
func TestAYesNeverGivesTheWordOfACallThatAsksANameTyped(t *testing.T) {
	for name, asked := range map[string]struct {
		handler call.Handler
		input   string
	}{
		"a name": {erase, `{"name":"letter"}`},
		"a word": {wipe, `{}`},
	} {
		if _, err := asked.handler.Invoke(confirmation.Given(context.Background()), json.RawMessage(asked.input), nil); err == nil || failure.From(err).Mode.Type != failure.NeedsConfirmation {
			t.Errorf("%s: a yes gave the word: %v", name, err)
		}
	}
}

func TestAnArgumentThatMayBeLeftOutIsLeftOutOnlyAtTheEnd(t *testing.T) {
	usage := "command.bad-usage: demo specimen look [<name>] [--json]"
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"left out":  {[]string{"specimen", "look"}, 0, `{"name":""}` + "\n", ""},
		"given":     {[]string{"specimen", "look", "letter"}, 0, `{"name":"letter"}` + "\n", ""},
		"two words": {[]string{"specimen", "look", "letter", "parcel"}, 2, "", usage},
	}
	for name, c := range cases {
		exit, answered, refused := command.Program{Name: "demo", Calls: []call.Handler{look}}.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
}

func TestADeclarationTheCommandCannotReadIsRefusedWhenItIsBound(t *testing.T) {
	type after struct {
		First  string `json:"first" call:"argument,optional"`
		Second string `json:"second" call:"argument"`
	}
	confirm := func(burnInput) confirmation.Action { return confirmation.Action{Consequence: "it"} }
	for name, bind := range map[string]func(){
		"an argument needed after one left out": func() {
			call.Bind(call.Declaration[after, after]{Name: "specimen.after"}, func(_ context.Context, in after) (after, error) { return in, nil })
		},
		"a name that is no argument": func() {
			call.Bind(call.Declaration[burnInput, burnt]{Name: "specimen.erase", Confirm: confirm, Names: "voice"}, func(_ context.Context, in burnInput) (burnt, error) { return burnt(in), nil })
		},
		"a name for a call that destroys nothing": func() {
			call.Bind(call.Declaration[burnInput, burnt]{Name: "specimen.erase", Names: "name"}, func(_ context.Context, in burnInput) (burnt, error) { return burnt(in), nil })
		},
		"a name that may be left out": func() {
			call.Bind(call.Declaration[lookInput, lookInput]{Name: "specimen.look", Confirm: func(lookInput) confirmation.Action { return confirmation.Action{} }, Names: "name"}, func(_ context.Context, in lookInput) (lookInput, error) { return in, nil })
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
