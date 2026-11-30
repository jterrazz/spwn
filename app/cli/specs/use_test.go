package specs_test

import (
	"bytes"
	"context"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/infrastructure/outbound/uses"
	"spwn.sh/app/cli/presentation/presenter"
	"spwn.sh/app/cli/presentation/ui"
	held "spwn.sh/app/engine"
	life "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/system"
)

// value: the choices of terminals, kept in memory: `t1` uses `build`, `t3` came back to This Mac from `build`.
type chosen map[string]gateway.Choice

func (c chosen) Read(_ context.Context, terminal string) (gateway.Choice, bool, error) {
	choice, found := c[terminal]
	return choice, found, nil
}

func (c chosen) Write(_ context.Context, terminal string, choice gateway.Choice) error {
	c[terminal] = choice
	return nil
}

// value: an engine that answers every command with the words it was asked, as words or as the document of a call.
type echo struct {
	asked *[][]string
	call  string
}

func (e echo) Ask(_ context.Context, words []string, each func(gateway.Answer)) error {
	*e.asked = append(*e.asked, words)
	if e.call != "" {
		each(gateway.Answer{Call: e.call, Document: strings.Join(words, " ")})
		return nil
	}
	each(gateway.Answer{Words: strings.Join(words, " ") + "\n"})
	return nil
}

func sayings(t *testing.T) map[string]gateway.Message {
	t.Helper()
	raw, err := os.ReadFile("../messages.yaml")
	if err != nil {
		t.Fatal(err)
	}
	said, err := terminal.Messages(raw, "spwn-next")
	if err != nil {
		t.Fatal(err)
	}
	return said
}

// value: a command line over an engine and the choices of terminals, its streams read as a pipe.
func choosing(t *testing.T, engine gateway.Engine, choices gateway.Uses, at string, reader terminal.Reader) (command.Run, *bytes.Buffer, *bytes.Buffer) {
	said := sayings(t)
	var out, errs bytes.Buffer
	asData := data.JSON{Out: &out}
	return command.Run{
		Name:     "spwn-next",
		Engine:   engine,
		Drawn:    &terminal.Drawn{Out: &out, Err: &errs, Answers: reader, Refusals: reader, Present: presenter.Present, Data: asData, Said: said},
		Data:     asData,
		NotOpen:  said["not-open"],
		Terminal: at,
		Uses:     choices,
		On: func(words []string) (bool, bool) {
			return words[0] == "plugins", slices.Contains(words, "--on")
		},
		Header: terminal.Header{Err: &errs, Reader: reader, Said: said},
		Now:    func() time.Time { return time.Date(2026, 11, 30, 14, 2, 0, 0, time.UTC) },
	}, &out, &errs
}

func kept() chosen {
	return chosen{
		"t1": {Machine: "build", Since: time.Date(2026, 11, 30, 14, 2, 0, 0, time.UTC)},
		"t3": {Before: "build", Since: time.Date(2026, 11, 30, 14, 3, 0, 0, time.UTC)},
	}
}

// invariant: a command that acts on a machine, typed with no `--on` in a terminal that used one, is asked with that
// machine and says it on the stream of refusals first, in the plain line for a pipe; the answer stays as it is. A
// command that acts on no machine, one that gives `--on` or `--all-machines`, a terminal that chose none, one that
// came back to This Mac and one with no name say nothing and send none.
func TestACommandRunsWhereUseChoseAndSaysIt(t *testing.T) {
	for _, c := range []struct {
		terminal string
		args     []string
		asked    string
		header   string
	}{
		{"t1", []string{"plugins", "list"}, "plugins list --on build", "on build (spwn-next use)\n"},
		{"t1", []string{"plugins", "list", "--on", "dev"}, "plugins list --on dev", ""},
		{"t1", []string{"plugins", "list", "--all-machines"}, "plugins list --all-machines", ""},
		{"t1", []string{"status"}, "status", ""},
		{"t2", []string{"plugins", "list"}, "plugins list", ""},
		{"t3", []string{"plugins", "list"}, "plugins list", ""},
		{"", []string{"plugins", "list"}, "plugins list", ""},
	} {
		var asked [][]string
		run, out, errs := choosing(t, echo{asked: &asked}, kept(), c.terminal, terminal.Pipe)
		if exit := run.Do(context.Background(), c.args); exit != 0 || out.String() != c.asked+"\n" || errs.String() != c.header {
			t.Errorf("%s %v: exit %d, out %q, err %q", c.terminal, c.args, exit, out.String(), errs.String())
		}
	}
}

// invariant: under `--json`, what `use` redirects prints on standard output byte for byte what `--on` prints, and
// the document names the machine it answered for; one that runs on This Mac names none.
func TestTheDataOfARedirectedCommandIsTheDataOfOn(t *testing.T) {
	answer := func(at string, args ...string) (string, string) {
		var asked [][]string
		run, out, errs := choosing(t, echo{asked: &asked, call: "plugins.list"}, kept(), at, terminal.Pipe)
		if exit := run.Do(context.Background(), args); exit != 0 {
			t.Fatalf("%s %v: exit %d, %s", at, args, exit, errs.String())
		}
		return out.String(), errs.String()
	}
	used, header := answer("t1", "plugins", "list", "--json")
	given, _ := answer("t2", "plugins", "list", "--on", "build", "--json")
	if used != given || header != "on build (spwn-next use)\n" {
		t.Errorf("by use %q, header %q; by --on %q", used, header, given)
	}
	if want := `{"data":"plugins list --on build","citation":null,"machine":"build"}` + "\n"; used != want {
		t.Errorf("by use %q, want %q", used, want)
	}
	if here, _ := answer("t2", "plugins", "list", "--json"); here != `{"data":"plugins list","citation":null}`+"\n" {
		t.Errorf("on This Mac %q", here)
	}
}

// invariant: `use` is answered by the command line alone, with Spwn closed as open: it asks no engine. Bare, it says
// This Mac in a terminal that chose none; it keeps the machine named for this terminal alone, `-` goes back to the one
// before and forth again, This Mac is no machine, and `-` in a terminal that used no other is refused.
func TestUseKeepsTheMachineOfThisTerminalWithSpwnClosed(t *testing.T) {
	home := t.TempDir()
	folder := uses.Folder{Home: home, State: filepath.Join(home, ".local/state/spwn-next"), Open: system.Folder, Placed: held.Placed}
	ask := func(at string, args ...string) (int, string, string) {
		var asked [][]string
		run, out, errs := choosing(t, refusing{gateway.Closed}, folder, at, terminal.Pipe)
		run.Engine = asking{refusing{gateway.Closed}, &asked}
		exit := run.Do(context.Background(), append(args, "--json"))
		if len(asked) != 0 {
			t.Errorf("%s use %v asked the engine %v", at, args, asked)
		}
		return exit, out.String(), errs.String()
	}
	at := `"since":"2026-11-30T14:02:00Z"`
	for _, c := range []struct {
		terminal string
		args     []string
		exit     int
		says     string
	}{
		{"t1", []string{"use"}, 0, `{"data":{"terminal":"t1","machine":"This Mac","before":"","since":""},"citation":null}`},
		{"t1", []string{"use", "-"}, 2, `"code":"engine.none-before"`},
		{"t1", []string{"use", "mini/build"}, 0, `{"data":{"terminal":"t1","machine":"mini/build","before":"This Mac",` + at + `},"citation":null}`},
		{"t2", []string{"use"}, 0, `{"data":{"terminal":"t2","machine":"This Mac","before":"","since":""},"citation":null}`},
		{"t1", []string{"use"}, 0, `{"data":{"terminal":"t1","machine":"mini/build","before":"This Mac",` + at + `},"citation":null}`},
		{"t1", []string{"use", "-"}, 0, `{"data":{"terminal":"t1","machine":"This Mac","before":"mini/build",` + at + `},"citation":null}`},
		{"t1", []string{"use", "-"}, 0, `{"data":{"terminal":"t1","machine":"mini/build","before":"This Mac",` + at + `},"citation":null}`},
		{"t1", []string{"use", "This Mac"}, 0, `{"data":{"terminal":"t1","machine":"This Mac","before":"mini/build",` + at + `},"citation":null}`},
		{"", []string{"use"}, 2, `"code":"engine.no-terminal"`},
		{"../t1", []string{"use", "build"}, 2, `"code":"engine.no-terminal"`},
	} {
		exit, out, errs := ask(c.terminal, c.args...)
		if exit != c.exit || !strings.Contains(out, c.says) {
			t.Errorf("%s %v: exit %d, want %d; out %q, want %q; err %q", c.terminal, c.args, exit, c.exit, out, c.says, errs)
		}
	}
	file, err := os.Stat(filepath.Join(home, ".local/state/spwn-next/use/t1"))
	if err != nil || file.Mode().Perm() != 0o600 {
		t.Errorf("the choice of t1 is not one file of its own: %v %v", file, err)
	}
	if state, err := os.Stat(filepath.Join(home, ".local/state/spwn-next")); err != nil || state.Mode().Perm() != 0o700 {
		t.Errorf("the folder of the state is not made as the engine makes it, 0700: %v %v", state, err)
	}
	if _, err := os.Stat(filepath.Join(home, ".local/state/spwn-next/use/t2")); !os.IsNotExist(err) {
		t.Errorf("a terminal that chose nothing keeps a file: %v", err)
	}
	var names []string
	_ = fs.WalkDir(os.DirFS(home), ".", func(name string, _ fs.DirEntry, _ error) error {
		names = append(names, name)
		return nil
	})
	if want := []string{".", ".local", ".local/state", ".local/state/spwn-next", ".local/state/spwn-next/use", ".local/state/spwn-next/use/t1"}; !slices.Equal(names, want) {
		t.Errorf("use left %v in the home, want %v", names, want)
	}
}

// value: an engine that keeps what it is asked, then answers as the one it wraps.
type asking struct {
	gateway.Engine
	asked *[][]string
}

func (a asking) Ask(ctx context.Context, words []string, each func(gateway.Answer)) error {
	*a.asked = append(*a.asked, words)
	return a.Engine.Ask(ctx, words, each)
}

// invariant: a choice that has nowhere to be kept, a folder of state outside the home, refuses `use` and the commands
// it would redirect, never running them on This Mac.
func TestAChoiceWithNowhereToBeKeptIsRefused(t *testing.T) {
	home := t.TempDir()
	folder := uses.Folder{Home: home, State: t.TempDir(), Open: system.Folder, Placed: held.Placed}
	var asked [][]string
	for _, args := range [][]string{{"use", "build"}, {"plugins", "list"}} {
		run, out, errs := choosing(t, echo{asked: &asked}, folder, "t1", terminal.Pipe)
		exit := run.Do(context.Background(), append(args, "--json"))
		if exit != int(life.Unkept.Type.Exit()) || !strings.Contains(out.String(), `"code":"`+string(life.Unkept.Code)+`"`) {
			t.Errorf("%v: exit %d, out %q, err %q", args, exit, out.String(), errs.String())
		}
	}
	if len(asked) != 0 {
		t.Errorf("a command was asked of the engine with its machine unread: %v", asked)
	}
}

// invariant: bare, `use` is drawn as the machine the terminal runs on, This Mac when it chose none.
func TestUseIsDrawnAsTheMachineItRunsOn(t *testing.T) {
	for _, c := range []struct {
		used    life.Used
		machine string
	}{
		{life.Used{Terminal: "t2", Machine: life.Here}, life.Here},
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

// invariant: a person reads the header in the accent, the hour on this Mac's clock, then one empty line, on the
// stream of refusals; the answer is what it is without it.
func TestAPersonReadsTheHeaderWithItsHour(t *testing.T) {
	var asked [][]string
	run, out, errs := choosing(t, echo{asked: &asked}, kept(), "t1", terminal.Person)
	run.Do(context.Background(), []string{"plugins", "list"})
	at := time.Date(2026, 11, 30, 14, 2, 0, 0, time.UTC).Local().Format("15:04")
	if want := "\x1b[34m▸ on build · chosen by spwn-next use at " + at + " · spwn-next use - comes back\x1b[0m\n\n"; errs.String() != want {
		t.Errorf("header %q", errs.String())
	}
	if out.String() != "plugins list --on build\n" {
		t.Errorf("answer %q", out.String())
	}
}
