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

type publishInput struct {
	Name string `json:"name" call:"argument" help:"what is published"`
	To   string `json:"to" call:"flag" help:"who reads it: friends or everyone"`
}

var publish = call.Bind(call.Declaration[publishInput, publishInput]{
	Name:    "specimen.publish",
	Summary: "Publish something to friends, or to everyone once everyone is typed again.",
	Example: "specimen publish letter --to everyone --confirm everyone",
	Confirm: func(in publishInput) confirmation.Action {
		return confirmation.Action{Consequence: in.Name + " read by everyone"}
	},
	Word: "everyone",
	When: "to",
}, func(_ context.Context, in publishInput) (publishInput, error) {
	return in, nil
})

// invariant: a call whose word is asked when an input holds it asks that word then, and nothing otherwise: the same in
// this process and across the socket, and a caller that gives no word, as a paired Mac gives none, is refused it.
func TestAWordAskedWhenAnInputHoldsIt(t *testing.T) {
	usage := "command.bad-usage: demo specimen publish <name> [--to <to>] [--confirm everyone] [--json]"
	cases := map[string]struct {
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		"to friends, no word":       {[]string{"specimen", "publish", "letter", "--to", "friends"}, 0, `{"name":"letter","to":"friends"}` + "\n", ""},
		"to friends, the word":      {[]string{"specimen", "publish", "letter", "--to", "friends", "--confirm", "everyone"}, 2, "", usage},
		"to everyone, no word":      {[]string{"specimen", "publish", "letter", "--to", "everyone"}, 2, "", "confirmation.word-needed: everyone: letter read by everyone"},
		"to everyone, a yes":        {[]string{"specimen", "publish", "letter", "--to", "everyone", "--yes"}, 2, "", usage},
		"to everyone, another word": {[]string{"specimen", "publish", "letter", "--to", "everyone", "--confirm", "letter"}, 2, "", "confirmation.mismatch: letter"},
		"to everyone, the word":     {[]string{"specimen", "publish", "letter", "--to", "everyone", "--confirm", "everyone"}, 0, `{"name":"letter","to":"everyone"}` + "\n", ""},
	}
	for _, calls := range [][]call.Handler{{publish}, across([]call.Handler{publish})} {
		for name, c := range cases {
			exit, answered, refused := command.Program{Name: "demo", Calls: calls}.Told(context.Background(), c.args)
			if exit != c.exit || answered != c.answered || refused != c.refused {
				t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", name, exit, c.exit, answered, c.answered, refused, c.refused)
			}
		}
	}
	if _, err := publish.Invoke(context.Background(), json.RawMessage(`{"name":"letter","To":"everyone"}`), nil); err == nil || !strings.HasPrefix(err.Error(), "confirmation.word-needed") {
		t.Errorf("a caller with no word published to everyone: %v", err)
	}
	if help := command.Help("demo", publish.Meta()); !strings.Contains(help, "  --confirm: with --to everyone, type everyone again") {
		t.Errorf("the help does not say when the word is asked:\n%s", help)
	}
}
