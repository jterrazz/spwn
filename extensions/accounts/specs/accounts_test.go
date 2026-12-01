package specs_test

import (
	"context"
	"encoding/json"
	"reflect"
	"slices"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts"
	"spwn.sh/specs/systems"
)

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, accounts.Extension())
}

const (
	noProvider = "accounts.no-provider: eas"
	unplugged  = "accounts.machine-failed: off: the machine does not answer"
)

// invariant: every declared outcome of every call, once, through the command the core derives: `seen` is a fake
// Ubuntu signed in to one provider of two, which its models answer for; `dev` is held in memory, since no model says
// yet what a sign-in or a sign-out prints; `off` does not answer. What each answers is exact.
func TestEveryDeclaredOutcomeOfAccounts(t *testing.T) {
	e := accounts.Extension()
	ubuntu := systems.Ubuntu()
	ubuntu.Ground.Files[ubuntu.Ground.Home+"/.config/gh/hosts.yml"] = "github.com:\n    oauth_token: a-token-github-takes\n    user: ada\n"
	ubuntu.Ground.Signed = map[string]string{"a-token-github-takes": "ada@example.com"}
	seen := extensiontest.NewMachine("seen", e).On(ubuntu)
	dev := extensiontest.NewMachine("dev", e).
		Answer("ada@example.com\n", 0, "gh", "api", "user", "--jq", ".login").
		Answer("", 0, "gh", "auth", "logout").
		Answer("npm error code ENEEDAUTH\n", 1, "npm", "whoami", "--logs-max=0").
		Answer("1A2B-3C4D\n", 0, "npm", "login")
	off := extensiontest.NewMachine("off", e).Unplug()
	outcomes := []struct {
		call     string
		outcome  string
		on       *extensiontest.Machine
		args     []string
		exit     int
		answered string
		refused  string
	}{
		{"accounts.list", "done", seen, []string{"accounts", "list", "--on", "seen"}, 0,
			`{"machine":"seen","signins":[{"provider":"gh","label":"GitHub","state":"signed-in","who":"a…@example.com"},{"provider":"npm","label":"npm","state":"signed-out","who":""}]}` + "\n", ""},
		{"accounts.list", "accounts.machine-failed", off, []string{"accounts", "list", "--on", "off"}, 1, "", unplugged},

		{"accounts.sign-in", "done", dev, []string{"accounts", "sign-in", "--on", "dev", "npm"}, 0, `{"machine":"dev","provider":"npm","code":"1A2B-3C4D"}` + "\n", ""},
		{"accounts.sign-in", "accounts.already-signed-in", dev, []string{"accounts", "sign-in", "--on", "dev", "gh"}, 2, "", "accounts.already-signed-in: gh as a…@example.com"},
		{"accounts.sign-in", "accounts.no-provider", dev, []string{"accounts", "sign-in", "--on", "dev", "eas"}, 2, "", noProvider},
		{"accounts.sign-in", "accounts.machine-failed", off, []string{"accounts", "sign-in", "--on", "off", "gh"}, 1, "", unplugged},

		{"accounts.sign-out", "no word, nobody signed out", dev, []string{"accounts", "sign-out", "--on", "dev", "gh"}, 2, "",
			"confirmation.needed: the sign-in to gh on the machine, until it is signed in again"},
		{"accounts.sign-out", "done", dev, []string{"accounts", "sign-out", "--on", "dev", "gh", "--yes"}, 0, `{"machine":"dev","provider":"gh"}` + "\n", ""},
		{"accounts.sign-out", "accounts.not-signed-in", dev, []string{"accounts", "sign-out", "--on", "dev", "npm", "--yes"}, 2, "", "accounts.not-signed-in: npm"},
		{"accounts.sign-out", "accounts.no-provider", dev, []string{"accounts", "sign-out", "--on", "dev", "eas", "--yes"}, 2, "", noProvider},
		{"accounts.sign-out", "accounts.machine-failed", off, []string{"accounts", "sign-out", "--on", "off", "gh", "--yes"}, 1, "", unplugged},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := o.on.Command(o.args...)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, bound := range e.Calls {
		meta := bound(nil).Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}

// invariant: the key plans one step per provider the machine is not signed in to, runs none of them, and refuses a
// provider nothing offers.
func TestTheKeyPlansTheSignInsThatAreMissing(t *testing.T) {
	e := accounts.Extension()
	dev := extensiontest.NewMachine("dev", e).Answer("ada\n", 0, "gh", "api", "user", "--jq", ".login")
	steps, err := e.Keys[0].Plan(context.Background(), dev, json.RawMessage(`["gh","npm"]`))
	want := extension.WritesUnknown("sign dev in to npm", []string{"npm", "login"}, "the tool signed in to keeps its credentials where it chooses")
	if err != nil || len(steps) != 1 || !reflect.DeepEqual(steps[0], want) {
		t.Errorf("got %+v, %v", steps, err)
	}
	if slices.Contains(dev.Ran, "npm login") {
		t.Errorf("the plan ran a step: %q", dev.Ran)
	}
	if _, err := e.Keys[0].Plan(context.Background(), dev, json.RawMessage(`["eas"]`)); err == nil || err.Error() != `no sign-in is offered under the name "eas"` {
		t.Errorf("a provider nothing offers: got %v", err)
	}
}
