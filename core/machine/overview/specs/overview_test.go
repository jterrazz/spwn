package specs_test

import (
	"context"
	"errors"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/overview"
)

// value: three checks of the proofs: one that finds, one that finds nothing, one that cannot be read.
var checks = []extension.Check{
	{Name: "lights", Read: func(_ context.Context, machine extension.Machine) ([]extension.Finding, error) {
		return []extension.Finding{{Says: "the lights of " + machine.Name() + " are on", Repair: "turn them off"}}, nil
	}},
	{Name: "doors", Read: func(context.Context, extension.Machine) ([]extension.Finding, error) { return nil, nil }},
	{Name: "windows", Read: func(context.Context, extension.Machine) ([]extension.Finding, error) {
		return nil, errors.New("the room is dark")
	}},
}

// value: two pages of the proofs that say a line: one that says it, one whose line cannot be read.
var briefs = []extension.Page{
	{ID: "lamp", Title: "Lamp", Brief: func(_ context.Context, machine extension.Machine) (string, error) {
		return "the lamp of " + machine.Name() + " is lit", nil
	}},
	{ID: "blind", Title: "Blind", Brief: func(context.Context, extension.Machine) (string, error) {
		return "", errors.New("the room is dark")
	}},
}

// invariant: one reading runs every check; a check that cannot be read is a finding beside the others, never a
// failure of the page. One read says the line of every page, and a line that cannot be read says so in its place.
func TestEveryDeclaredOutcomeOfOverview(t *testing.T) {
	dev := extensiontest.NewMachine("dev", overview.Compose(checks, briefs))
	exit, stdout, stderr := dev.Command("overview", "read", "dev")
	want := "machine: dev\nlights  the lights of dev are on  turn them off\nwindows  this check could not be read: the room is dark  read the overview again, and report the check if it stays unread\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Errorf("as text: exit %d\n stdout %q\n   want %q\n stderr %q", exit, stdout, want, stderr)
	}
	quiet := extensiontest.NewMachine("dev", overview.Compose(nil, nil))
	exit, stdout, stderr = quiet.Command("overview", "read", "dev", "--json")
	if exit != 0 || stdout != `{"data":{"machine":"dev","findings":[]},"citation":null}`+"\n" || stderr != "" {
		t.Errorf("with no check, as a document: exit %d, stdout %q, stderr %q", exit, stdout, stderr)
	}
	exit, stdout, stderr = dev.Command("overview", "brief", "dev")
	want = "machine: dev\nlamp  Lamp  the lamp of dev is lit\nblind  Blind  could not be read: the room is dark\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Errorf("the lines, as text: exit %d\n stdout %q\n   want %q\n stderr %q", exit, stdout, want, stderr)
	}
	exit, stdout, stderr = quiet.Command("overview", "brief", "dev", "--json")
	if exit != 0 || stdout != `{"data":{"machine":"dev","lines":[]},"citation":null}`+"\n" || stderr != "" {
		t.Errorf("with no page that says a line, as a document: exit %d, stdout %q, stderr %q", exit, stdout, stderr)
	}
}

func TestTheBrickConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, overview.Compose(nil, nil))
}
