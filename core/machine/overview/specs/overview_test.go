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
	want := `{"machine":"dev","findings":[{"check":"lights","says":"the lights of dev are on","repair":"turn them off"},` +
		`{"check":"windows","says":"this check could not be read: the room is dark","repair":"read the overview again, and report the check if it stays unread"}]}` + "\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Errorf("every check: exit %d\n answered %q\n     want %q\n refused %q", exit, stdout, want, stderr)
	}
	quiet := extensiontest.NewMachine("dev", overview.Compose(nil, nil))
	exit, stdout, stderr = quiet.Command("overview", "read", "dev")
	if exit != 0 || stdout != `{"machine":"dev","findings":[]}`+"\n" || stderr != "" {
		t.Errorf("with no check: exit %d, answered %q, refused %q", exit, stdout, stderr)
	}
	exit, stdout, stderr = dev.Command("overview", "brief", "dev")
	want = `{"machine":"dev","lines":[{"page":"lamp","title":"Lamp","says":"the lamp of dev is lit"},{"page":"blind","title":"Blind","says":"could not be read: the room is dark"}]}` + "\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Errorf("the lines: exit %d\n answered %q\n     want %q\n refused %q", exit, stdout, want, stderr)
	}
	exit, stdout, stderr = quiet.Command("overview", "brief", "dev")
	if exit != 0 || stdout != `{"machine":"dev","lines":[]}`+"\n" || stderr != "" {
		t.Errorf("with no page that says a line, as a document: exit %d, stdout %q, stderr %q", exit, stdout, stderr)
	}
}

func TestTheBrickConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, overview.Compose(nil, nil))
}
