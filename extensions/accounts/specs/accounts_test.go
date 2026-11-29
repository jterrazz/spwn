package specs_test

import (
	"context"
	"encoding/json"
	"slices"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts"
)

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, accounts.Extension())
}

const (
	noProvider = "error: accounts.no-provider: eas\n  no entry of the store offers a sign-in under that name\n  repair: run `accounts list <machine>` to read the names, or add `store/sign-in/<name>/entry.yaml`\n"
	failedTail = "\n  the provider's program did not answer on the machine as its entry says it does\n  repair: check that the machine is running and holds the program, then run it again\n"
	unplugged  = "error: accounts.machine-failed: off: the machine does not answer" + failedTail
)

// invariant: every declared outcome of every call, once, through the command the core derives, on machines held in
// memory: `dev` is signed in to one provider of two, `off` does not answer. The streams are exact.
func TestEveryDeclaredOutcomeOfAccounts(t *testing.T) {
	e := accounts.Extension()
	dev := extensiontest.NewMachine("dev", e).
		Answer("ada@example.com\n", 0, "gh", "api", "user", "--jq", ".login").
		Answer("", 0, "gh", "auth", "logout").
		Answer("", 1, "npm", "whoami").
		Answer("1A2B-3C4D\n", 0, "npm", "login")
	off := extensiontest.NewMachine("off", e).Unplug()
	outcomes := []struct {
		call    string
		outcome string
		on      *extensiontest.Machine
		args    []string
		exit    int
		stdout  string
		stderr  string
	}{
		{"accounts.list", "done", dev, []string{"accounts", "list", "dev"}, 0, "machine: dev\ngh  GitHub  signed-in  a…@example.com\nnpm  npm  signed-out  \n", ""},
		{"accounts.list", "done, as a document", dev, []string{"accounts", "list", "dev", "--json"}, 0,
			`{"machine":"dev","signins":[{"provider":"gh","label":"GitHub","state":"signed-in","who":"a…@example.com"},{"provider":"npm","label":"npm","state":"signed-out","who":""}]}` + "\n", ""},
		{"accounts.list", "accounts.machine-failed", off, []string{"accounts", "list", "off"}, 1, "", unplugged},

		{"accounts.sign-in", "done", dev, []string{"accounts", "sign-in", "dev", "npm"}, 0, "machine: dev\nprovider: npm\ncode: 1A2B-3C4D\n", ""},
		{"accounts.sign-in", "accounts.already-signed-in", dev, []string{"accounts", "sign-in", "dev", "gh"}, 2, "",
			"error: accounts.already-signed-in: gh as a…@example.com\n  the machine is signed in to this provider already\n  repair: nothing to do, or sign out first with `accounts sign-out`\n"},
		{"accounts.sign-in", "accounts.no-provider", dev, []string{"accounts", "sign-in", "dev", "eas"}, 2, "", noProvider},
		{"accounts.sign-in", "accounts.machine-failed", off, []string{"accounts", "sign-in", "off", "gh"}, 1, "", unplugged},

		{"accounts.sign-out", "done", dev, []string{"accounts", "sign-out", "dev", "gh", "--json"}, 0, `{"machine":"dev","provider":"gh"}` + "\n", ""},
		{"accounts.sign-out", "accounts.not-signed-in", dev, []string{"accounts", "sign-out", "dev", "npm"}, 2, "",
			"error: accounts.not-signed-in: npm\n  nobody is signed in to this provider on the machine\n  repair: nothing to do: `accounts list <machine>` shows it signed out\n"},
		{"accounts.sign-out", "accounts.no-provider", dev, []string{"accounts", "sign-out", "dev", "eas"}, 2, "", noProvider},
		{"accounts.sign-out", "accounts.machine-failed", off, []string{"accounts", "sign-out", "off", "gh"}, 1, "", unplugged},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, stdout, stderr := o.on.Command(o.args...)
		if exit != o.exit || stdout != o.stdout || stderr != o.stderr {
			t.Errorf("%s, %s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", o.call, o.outcome, exit, o.exit, stdout, o.stdout, stderr, o.stderr)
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
	want := []extension.Step{{Does: "sign dev in to npm", Run: []string{"npm", "login"}}}
	if err != nil || len(steps) != 1 || steps[0].Does != want[0].Does || !slices.Equal(steps[0].Run, want[0].Run) {
		t.Errorf("got %+v, %v", steps, err)
	}
	if slices.Contains(dev.Ran, "npm login") {
		t.Errorf("the plan ran a step: %q", dev.Ran)
	}
	if _, err := e.Keys[0].Plan(context.Background(), dev, json.RawMessage(`["eas"]`)); err == nil || err.Error() != `no sign-in is offered under the name "eas"` {
		t.Errorf("a provider nothing offers: got %v", err)
	}
}

// invariant: a sign-in that no longer works is a finding with the command that repairs it; a signed-out provider
// is not one.
func TestTheCheckFindsASignInThatExpired(t *testing.T) {
	e := accounts.Extension()
	old := extensiontest.NewMachine("old", e).Answer("token expired\n", 4, "gh", "api", "user", "--jq", ".login")
	findings, err := e.Checks[0].Read(context.Background(), old)
	want := extension.Finding{Says: "the sign-in to GitHub has expired", Repair: "run `accounts sign-in old gh`"}
	if err != nil || len(findings) != 1 || findings[0] != want {
		t.Errorf("got %+v, %v", findings, err)
	}
}
