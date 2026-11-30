package specs_test

import (
	"bytes"
	"context"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
	"spwn.sh/app/cli/presentation/ui"
	life "spwn.sh/core/engine/engine/contract"
)

// value: an engine whose terminal `t1` uses `build`, which answers every other command with the words it was asked.
type chose struct{ asked *[][]string }

func (c chose) Ask(_ context.Context, words []string, each func(gateway.Answer)) error {
	*c.asked = append(*c.asked, words)
	if words[0] == "use" {
		used := life.Used{Terminal: "t2"}
		if slices.Contains(words, "t1") {
			used = life.Used{Terminal: "t1", Machine: "build", Before: "This Mac", Since: "2026-11-30T14:02:00Z"}
		}
		if slices.Contains(words, "t3") {
			used = life.Used{Terminal: "t3", Machine: life.Here, Before: "build", Since: "2026-11-30T14:03:00Z"}
		}
		each(gateway.Answer{Call: life.UseOf.Name, Document: used})
		return nil
	}
	each(gateway.Answer{Words: strings.Join(words, " ") + "\n"})
	return nil
}

// invariant: a command that acts on a machine, typed with no `--on` in a terminal that used one, is asked with that
// machine and says it on the stream of refusals first, in the plain line for a pipe; the answer stays as it is. A
// command that acts on no machine, one that gives `--on`, a terminal that chose none and one that came back to This
// Mac say nothing and send none.
func TestACommandRunsWhereUseChoseAndSaysIt(t *testing.T) {
	raw, err := os.ReadFile("../messages.yaml")
	if err != nil {
		t.Fatal(err)
	}
	said, err := terminal.Messages(raw, "spwn-next")
	if err != nil {
		t.Fatal(err)
	}
	acting := func(words []string) (bool, bool) {
		return words[0] == "plugins", slices.Contains(words, "--on")
	}
	for _, c := range []struct {
		terminal string
		args     []string
		asked    string
		header   string
	}{
		{"t1", []string{"plugins", "list"}, "plugins list --on build", "on build (spwn-next use)\n"},
		{"t1", []string{"plugins", "list", "--on", "dev"}, "plugins list --on dev", ""},
		{"t1", []string{"status"}, "status", ""},
		{"t2", []string{"plugins", "list"}, "plugins list", ""},
		{"t3", []string{"plugins", "list"}, "plugins list", ""},
		{"", []string{"plugins", "list"}, "plugins list", ""},
	} {
		var asked [][]string
		var out, errs bytes.Buffer
		asData := data.JSON{Out: &out}
		run := command.Run{
			Engine:   chose{asked: &asked},
			Drawn:    &terminal.Drawn{Out: &out, Err: &errs, Answers: terminal.Pipe, Refusals: terminal.Pipe, Present: presenter.Present, Data: asData, Said: said},
			Data:     asData,
			Terminal: c.terminal,
			On:       acting,
			Header:   terminal.Header{Err: &errs, Reader: terminal.Pipe, Said: said},
		}
		if exit := run.Do(context.Background(), c.args); exit != 0 || out.String() != c.asked+"\n" || errs.String() != c.header {
			t.Errorf("%s %v: exit %d, out %q, err %q", c.terminal, c.args, exit, out.String(), errs.String())
		}
	}
}

// invariant: bare, `use` is drawn as the machine the terminal runs on, This Mac when it chose none.
func TestUseIsDrawnAsTheMachineItRunsOn(t *testing.T) {
	for _, c := range []struct {
		used    life.Used
		machine string
	}{
		{life.Used{Terminal: "t2"}, life.Here},
		{life.Used{Terminal: "t1", Machine: "build", Before: life.Here, Since: "2026-11-30T14:02:00Z"}, "build"},
	} {
		view, drawn := presenter.Present(life.UseOf.Name, c.used)
		if !drawn || len(view.Blocks) != 1 {
			t.Fatalf("%+v: not drawn", c.used)
		}
		if table, is := view.Blocks[0].(ui.Table); !is || table.Rows[0][0].Text != c.machine {
			t.Errorf("%+v: drawn %+v", c.used, view.Blocks[0])
		}
	}
}

// invariant: a person reads the header in its tone, the hour on this Mac's clock, then one empty line.
func TestAPersonReadsTheHeaderWithItsHour(t *testing.T) {
	raw, err := os.ReadFile("../messages.yaml")
	if err != nil {
		t.Fatal(err)
	}
	said, err := terminal.Messages(raw, "spwn-next")
	if err != nil {
		t.Fatal(err)
	}
	var errs bytes.Buffer
	var asked [][]string
	run := command.Run{Engine: chose{asked: &asked}, Drawn: &terminal.Drawn{Out: &bytes.Buffer{}, Err: &errs}, Terminal: "t1", On: func([]string) (bool, bool) { return true, false }, Header: terminal.Header{Err: &errs, Reader: terminal.Person, Said: said}}
	run.Do(context.Background(), []string{"plugins", "list"})
	at := time.Date(2026, 11, 30, 14, 2, 0, 0, time.UTC).Local().Format("15:04")
	if want := "\x1b[1m▸ on build · chosen by spwn-next use at " + at + " · spwn-next use - comes back\x1b[0m\n\n"; errs.String() != want {
		t.Errorf("header %q", errs.String())
	}
}
