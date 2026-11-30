package specs_test

import (
	"bytes"
	"context"
	"os"
	"slices"
	"testing"

	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
)

// value: what answers alone, and the words it was asked.
type alone struct{ asked [][]string }

func (a *alone) Ask(_ context.Context, words []string, each func(gateway.Answer)) error {
	a.asked = append(a.asked, words)
	each(gateway.Answer{Call: "memory.dump", Document: map[string]any{"rows": []any{}}})
	return nil
}

func declared(t *testing.T) (map[string]string, []string) {
	t.Helper()
	raw, err := os.ReadFile("../commands.yaml")
	if err != nil {
		t.Fatal(err)
	}
	excepted, closed, err := terminal.Commands(raw)
	if err != nil {
		t.Fatal(err)
	}
	return excepted, closed
}

// invariant: the list of commands is what the command line reads of them: each exception names its call, and the
// commands declared `closed` are the ones that answer with Spwn closed.
func TestTheListOfCommandsIsWhatTheCommandLineReads(t *testing.T) {
	excepted, closed := declared(t)
	if excepted["reset"] != "memory.reset" {
		t.Errorf("reset reaches %q", excepted["reset"])
	}
	if !slices.Contains(closed, "memory dump") || slices.Contains(closed, "machines list") {
		t.Errorf("the closed commands are %v", closed)
	}
}

// invariant: with the engine not there, a command declared `closed` is answered by what answers alone, and any other
// says that Spwn is not open, never asking it.
func TestACommandDeclaredClosedIsAnsweredWithSpwnClosed(t *testing.T) {
	_, closed := declared(t)
	raw, err := os.ReadFile("../messages.yaml")
	if err != nil {
		t.Fatal(err)
	}
	said, err := terminal.Messages(raw, "spwn-next")
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		args  []string
		exit  int
		asked bool
	}{
		{[]string{"memory", "dump", "--json"}, 0, true},
		{[]string{"memory", "dump", "--store", "probe.one"}, 0, true},
		{[]string{"machines", "list"}, 3, false},
		{[]string{"memory", "reset", "--yes"}, 3, false},
	} {
		var out, errs bytes.Buffer
		asData := data.JSON{Out: &out}
		answered := &alone{}
		run := command.Run{
			Engine:  refusing{gateway.Closed},
			Drawn:   &terminal.Drawn{Out: &out, Err: &errs, Answers: terminal.Pipe, Refusals: terminal.Pipe, Present: presenter.Present, Data: asData, Said: said},
			Data:    asData,
			NotOpen: said["not-open"],
			Alone:   answered,
			Closed:  closed,
		}
		if exit := run.Do(context.Background(), c.args); exit != c.exit || (len(answered.asked) == 1) != c.asked {
			t.Errorf("%v: exit %d, want %d; asked alone %v; stderr %q", c.args, exit, c.exit, answered.asked, errs.String())
		}
	}
}
