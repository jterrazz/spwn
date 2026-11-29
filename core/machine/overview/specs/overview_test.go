package specs_test

import (
	"context"
	"errors"
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/extensiontest"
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

// invariant: one reading runs every check; a check that cannot be read is a finding beside the others, never a
// failure of the page.
func TestEveryDeclaredOutcomeOfOverview(t *testing.T) {
	dev := extensiontest.NewMachine("dev", overview.Compose(checks))
	exit, stdout, stderr := dev.Command("overview", "read", "dev")
	want := "machine: dev\nlights  the lights of dev are on  turn them off\nwindows  this check could not be read: the room is dark  read the overview again, and report the check if it stays unread\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Errorf("as text: exit %d\n stdout %q\n   want %q\n stderr %q", exit, stdout, want, stderr)
	}
	quiet := extensiontest.NewMachine("dev", overview.Compose(nil))
	exit, stdout, stderr = quiet.Command("overview", "read", "dev", "--json")
	if exit != 0 || stdout != `{"machine":"dev","findings":[]}`+"\n" || stderr != "" {
		t.Errorf("with no check, as a document: exit %d, stdout %q, stderr %q", exit, stdout, stderr)
	}
}

func TestTheBrickConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, overview.Compose(nil))
}
