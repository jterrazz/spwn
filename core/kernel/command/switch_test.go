package command_test

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
)

type probed struct {
	Check string `json:"check" call:"switch" help:"only say whether it would"`
}

type aimed struct {
	Check string `json:"check" call:"flag" help:"what is asked to know it answers"`
}

var (
	probe = call.Bind(call.Declaration[probed, probed]{Name: "specimen.probe", Summary: "Probe, or only say whether it would.", Example: "specimen probe --check"}, func(_ context.Context, in probed) (probed, error) {
		return in, nil
	})
	aim = call.Bind(call.Declaration[aimed, aimed]{Name: "specimen.aim", Summary: "Aim at what is checked.", Example: "specimen aim --check web:80"}, func(_ context.Context, in aimed) (aimed, error) {
		return in, nil
	})
)

// invariant: a name one call takes as a switch holds a value for a command whose call takes it as an option, and is
// still a switch for the call that takes it so.
func TestANameIsASwitchOnlyForTheCommandsThatTakeItSo(t *testing.T) {
	program := command.Program{Name: "spwn", Calls: []call.Handler{probe, aim}}
	if exit, answered, refused := program.Told(context.Background(), []string{"specimen", "aim", "--check", "web:80"}); exit != 0 || strings.TrimSpace(answered) != `{"check":"web:80"}` {
		t.Errorf("an option of the same name as a switch: exit %d, answered %q, refused %q", exit, answered, refused)
	}
	if exit, answered, refused := program.Told(context.Background(), []string{"specimen", "probe", "--check"}); exit != 0 || strings.TrimSpace(answered) != `{"check":"true"}` {
		t.Errorf("the switch: exit %d, answered %q, refused %q", exit, answered, refused)
	}
}
