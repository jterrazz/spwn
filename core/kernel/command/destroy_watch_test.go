package command_test

import (
	"context"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

type burnInput struct {
	Name string `json:"name" call:"argument" help:"what is burnt"`
}

type burnt struct {
	Name string `json:"name"`
}

var burn = call.Bind(call.Declaration[burnInput, burnt]{
	Name:    "specimen.burn",
	Summary: "Burn something.",
	Example: "specimen burn letter --yes",
	Confirm: func(in burnInput) confirmation.Action {
		return confirmation.Action{Consequence: in.Name + " and every copy of it"}
	},
}, func(_ context.Context, in burnInput) (burnt, error) {
	return burnt(in), nil
})

type count struct {
	Seen int `json:"seen"`
}

var tally = call.BindWatch(call.Declaration[struct{}, count]{
	Name:    "specimen.tally",
	Summary: "Count, and say so each time.",
	Example: "specimen tally",
}, func(_ context.Context, _ struct{}, each func(count)) error {
	each(count{1})
	each(count{2})
	return nil
})

type tailInput struct {
	Follow string `json:"follow" call:"switch" help:"keep answering"`
}

var tail = call.BindFollow(call.Declaration[tailInput, count]{
	Name:    "specimen.tail",
	Summary: "Count once, and on while it follows.",
	Example: "specimen tail --follow",
}, func(_ context.Context, in tailInput, each func(count)) error {
	each(count{1})
	if in.Follow == "true" {
		each(count{2})
	}
	return nil
})

var shred = call.BindPlan(call.Declaration[burnInput, burnt]{
	Name:    "specimen.shred",
	Summary: "Shred something.",
	Example: "specimen shred letter --yes",
	Confirm: func(in burnInput) confirmation.Action {
		return confirmation.Action{Consequence: in.Name}
	},
}, func(_ context.Context, in burnInput) (burnt, error) {
	return burnt(in), nil
}, func(_ context.Context, in burnInput) (call.Plan, error) {
	return call.Plan{Steps: []string{"shred " + in.Name}, Writes: []string{}}, nil
})

const burnHelp = `demo specimen burn <name> [--yes] [--json]

Burn something.

Inputs
  <name>: what is burnt
  --yes: confirm what the call destroys; without it the call lists the loss and stops

Example
  demo specimen burn letter --yes

Errors
`

func TestADestructiveCallAsksAndAWatchKeepsAnswering(t *testing.T) {
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"without the word, the loss is listed and nothing runs": {
			[]string{"specimen", "burn", "letter"}, 2, "", "confirmation.needed: letter and every copy of it",
		},
		"with the word":                   {[]string{"specimen", "burn", "letter", "--yes"}, 0, `{"name":"letter"}` + "\n", ""},
		"the help states the word":        {[]string{"specimen", "burn", "--help"}, 0, burnHelp, ""},
		"a watch, a document a change":    {[]string{"specimen", "tally"}, 0, `{"seen":1}` + "\n" + `{"seen":2}` + "\n", ""},
		"a follow not asked answers once": {[]string{"specimen", "tail"}, 0, `{"seen":1}` + "\n", ""},
		"the word after a switch is no value of it": {
			[]string{"specimen", "tail", "--follow", "specimen"}, 2, "", "command.bad-usage: demo specimen tail [--follow] [--json]",
		},
		"a follow asked answers each part": {[]string{"specimen", "tail", "--follow"}, 0, `{"seen":1}` + "\n" + `{"seen":2}` + "\n", ""},
		"a switch given a value is refused": {
			[]string{"specimen", "tail", "--follow=yes"}, 2, "", "command.bad-usage: demo specimen tail [--follow] [--json]",
		},
		"a plan is said before the word, and nothing runs": {
			[]string{"specimen", "shred", "letter", "--plan"}, 0, `{"steps":["shred letter"],"writes":[]}` + "\n", "",
		},
		"a call with no plan refuses one": {
			[]string{"specimen", "burn", "letter", "--plan"}, 2, "", "command.bad-usage: demo specimen burn <name> [--yes] [--json]",
		},
		"without a plan, the call that plans still asks": {
			[]string{"specimen", "shred", "letter"}, 2, "", "confirmation.needed: letter",
		},
	}
	for name, c := range cases {
		exit, answered, refused := command.Program{Name: "demo", Calls: []call.Handler{burn, tally, tail, shred}}.Told(context.Background(), c.args)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
		}
	}
}

func TestABrickAsksAnotherThroughItsDeclaration(t *testing.T) {
	declaration := call.Declaration[burnInput, burnt]{Name: "specimen.burn", Summary: "Burn something.", Example: "specimen burn letter"}
	router := &call.Router{}
	if _, err := call.Ask(context.Background(), router, declaration, burnInput{"letter"}); failure.From(err).Mode.Code != call.Unknown.Code {
		t.Errorf("a call no brick answers: %v, want %s", err, call.Unknown.Code)
	}
	router.List(call.Bind(declaration, func(_ context.Context, in burnInput) (burnt, error) { return burnt(in), nil }))
	if out, err := call.Ask(context.Background(), router, declaration, burnInput{"letter"}); err != nil || out.Name != "letter" {
		t.Errorf("a listed call: %v, %v", out, err)
	}
}
