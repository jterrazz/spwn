package specs_test

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/app/cli/application/command"
	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
	life "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/system"
	"spwn.sh/core/kernel/call"
	kernel "spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

// value: a person at the terminal, or none: the answer they type, every input they were asked, and every file they
// were handed to edit, by the editor it was opened in, which ends with the status given.
type seat struct {
	here   bool
	answer string
	exits  int
	asked  *[]string
	edited *[]string
}

func (s seat) Here() bool { return s.here }

func (s seat) Ask(in call.Input) (string, error) {
	*s.asked = append(*s.asked, in.Name+": "+in.Help)
	return s.answer, nil
}

func (s seat) Edit(_ context.Context, editor, file string) (int, error) {
	*s.edited = append(*s.edited, editor+" "+file)
	return s.exits, nil
}

func (s seat) Session(_ context.Context, program string, args []string) (int, error) {
	*s.edited = append(*s.edited, program+" "+strings.Join(args, "|"))
	return s.exits, nil
}

// value: the call `init` names in this proof, the refusal of a Mac with no name, and the question that answers it,
// as the core hands them for its own.
var (
	initCall = "example.init"
	unnamed  = failure.Mode{Code: "example.unnamed", Type: failure.Refused, When: "this Mac has no name yet", Repair: "give it one with --name"}
	question = gateway.Question{Call: initCall, Refused: unnamed, Input: "name"}
)

// value: an engine whose Mac has no name, which refuses `init` with none given, and answers every other command
// with its words.
type unnamedMac struct{ asked *[][]string }

func (u unnamedMac) Ask(_ context.Context, words []string, each func(gateway.Answer)) error {
	*u.asked = append(*u.asked, words)
	if words[0] == "init" && !slices.Contains(words, "--name") {
		return unnamed.Of("")
	}
	each(gateway.Answer{Words: strings.Join(words, " ") + "\n"})
	return nil
}

// value: the commands of a small program, as `completion` is handed them.
var typedCommands = []gateway.Typed{
	{Words: "machines list", Flags: []string{"--on", "--json", "--help"}},
	{Words: "machines start", Flags: []string{"--json", "--help"}},
	{Words: "open", Flags: []string{"--background", "--json", "--help"}},
}

func seated(t *testing.T, person seat, engine gateway.Engine, preferences string, args ...string) (int, string, string) {
	t.Helper()
	return seatedMaking(t, person, engine, preferences, nil, args...)
}

func seatedMaking(t *testing.T, person seat, engine gateway.Engine, preferences string, prepare func(context.Context) error, args ...string) (int, string, string) {
	t.Helper()
	said := sayings(t)
	var out, errs bytes.Buffer
	asData := data.JSON{Out: &out}
	run := command.Run{
		Name:          "spwn-next",
		Engine:        engine,
		Drawn:         &terminal.Drawn{Out: &out, Err: &errs, Answers: terminal.Pipe, Refusals: terminal.Pipe, Present: presenter.Present, Data: asData, Said: said},
		Data:          asData,
		NotOpen:       said["not-open"],
		Named:         func(words []string) (string, bool) { return initCall, words[0] == "init" },
		Shells:        terminal.Completion{Program: "spwn-next", Commands: typedCommands},
		Seat:          person,
		Editor:        "nano -w",
		Preferences:   preferences,
		Prepare:       prepare,
		NeedsTerminal: said["needs-terminal"],
		Questions:     []gateway.Question{question},
		Inputs: func(name string) []call.Input {
			if name != initCall {
				return nil
			}
			return []call.Input{{Name: "name", Help: "the name of this Mac, as other devices will see it"}}
		},
	}
	exit := run.Do(context.Background(), args)
	return exit, out.String(), errs.String()
}

func nobody() seat { return seat{asked: &[]string{}, edited: &[]string{}} }

// invariant: `completion` prints the script of the shell named on the standard output alone, asks no engine and
// writes no file: each shell offers the next words of the commands typed so far and, once they name a command, its
// flags; zsh loads its completion first when the shell has not, as a fresh Mac's has not. A shell with no script is
// refused by its sentence, exit 2.
func TestCompletionPrintsTheScriptOfItsShellAndAsksNoEngine(t *testing.T) {
	var asked [][]string
	for shell, lines := range map[string][]string{
		"bash": {`    'machines list'|'machines list '*) offered='--on --json --help' ;;`, `    'machines') offered='list start' ;;`, `    '') offered='machines open' ;;`, `complete -o default -F _spwn_next spwn-next`},
		"zsh":  {`#compdef spwn-next`, `(( ${+functions[compdef]} )) || { autoload -Uz compinit && compinit }`, `    'open'|'open '*) offered='--background --json --help' ;;`, `    'machines') offered='list start' ;;`, `compdef _spwn_next spwn-next`},
		"fish": {`complete -c spwn-next -f`, `complete -c spwn-next -n 'test "$(_spwn_next)" = "machines"' -a 'list start'`, `complete -c spwn-next -n 'string match -q -r -- "^machines list( |\$)" "$(_spwn_next)"' -a '--on --json --help'`},
	} {
		exit, out, errs := seated(t, nobody(), unnamedMac{asked: &asked}, "", "completion", shell)
		if exit != 0 || errs != "" {
			t.Fatalf("%s: exit %d, err %q", shell, exit, errs)
		}
		for _, line := range lines {
			if !slices.Contains(strings.Split(out, "\n"), line) {
				t.Errorf("%s: no line %q in\n%s", shell, line, out)
			}
		}
	}
	exit, _, errs := seated(t, nobody(), unnamedMac{asked: &asked}, "", "completion", "tcsh")
	if exit != 2 || errs != life.NoShell.When+": tcsh\n  repair: "+life.NoShell.Repair+"\n" {
		t.Errorf("tcsh: exit %d, err %q", exit, errs)
	}
	_, out, _ := seated(t, nobody(), unnamedMac{asked: &asked}, "", "completion", "tcsh", "--json")
	if !strings.Contains(out, `"code":"engine.no-shell"`) {
		t.Errorf("tcsh as data: %q", out)
	}
	if len(asked) != 0 {
		t.Errorf("completion asked the engine %v", asked)
	}
}

// invariant: what a shell completes is every command but the hidden ones, an extension's under the noun of its
// call, and the options `commands.yaml` gives a command no call answers, then `--json` and `--help`.
func TestTheCommandsTypedAreTheDeclaredOnesButTheHidden(t *testing.T) {
	declared := []byte(`commands:
    - { name: open, group: spwn, inputs: [{ name: background, as: switch }] }
    - { name: completion, group: spwn, inputs: [{ name: shell, as: argument }] }
    - { name: internal engine, group: internal }
`)
	typed, err := terminal.Typed(declared, kernel.Program{Name: "spwn-next"}, nil)
	want := []gateway.Typed{{Words: "completion", Flags: []string{"--json", "--help"}}, {Words: "open", Flags: []string{"--background", "--json", "--help"}}}
	if err != nil || !slices.EqualFunc(typed, want, func(a, b gateway.Typed) bool { return a.Words == b.Words && slices.Equal(a.Flags, b.Flags) }) {
		t.Errorf("got %+v, %v", typed, err)
	}
}

// invariant: `preferences edit` opens the owner's file in his editor only with a person at this terminal, and asks
// no engine; with none it is refused by the sentence of `needs-terminal`, exit 2, and opens nothing; its help needs
// no person. An editor that ended in a failure ends the command in one, exit 1.
func TestPreferencesEditOpensHisFileOnlyAtATerminal(t *testing.T) {
	var asked [][]string
	file := filepath.Join(t.TempDir(), ".config/spwn-next/preferences.yaml")
	said := sayings(t)
	for _, c := range []struct {
		here   bool
		exits  int
		exit   int
		opened []string
		err    string
	}{
		{true, 0, 0, []string{"nano -w " + file}, ""},
		{true, 1, 1, []string{"nano -w " + file}, ""},
		{false, 0, 2, nil, said["needs-terminal"].Says + "\n"},
	} {
		var edited []string
		exit, _, errs := seated(t, seat{here: c.here, exits: c.exits, asked: &[]string{}, edited: &edited}, unnamedMac{asked: &asked}, file, "preferences", "edit")
		if exit != c.exit || !slices.Equal(edited, c.opened) || errs != c.err {
			t.Errorf("here %v: exit %d, opened %v, err %q", c.here, exit, edited, errs)
		}
	}
	if exit, out, _ := seated(t, nobody(), unnamedMac{asked: &asked}, file, "preferences", "edit", "--help"); exit != 0 || !strings.Contains(out, life.EditOf.Summary) {
		t.Errorf("help: exit %d, %q", exit, out)
	}
	var homeless []string
	exit, out, errs := seated(t, seat{here: true, asked: &[]string{}, edited: &homeless}, unnamedMac{asked: &asked}, "", "preferences", "edit")
	if exit != 2 || errs != life.Homeless.When+"\n  repair: "+life.Homeless.Repair+"\n" || len(homeless) != 0 {
		t.Errorf("no home: exit %d, opened %v, %q", exit, homeless, errs)
	}
	if _, out, _ = seated(t, seat{here: true, asked: &[]string{}, edited: &homeless}, unnamedMac{asked: &asked}, "", "preferences", "edit", "--json"); !strings.Contains(out, `"code":"`+string(life.Homeless.Code)+`"`) {
		t.Errorf("no home as data: %q", out)
	}
	if len(asked) != 0 {
		t.Errorf("preferences edit asked the engine %v", asked)
	}
}

// invariant: `preferences edit` with the folder of the file missing makes that folder, and only it, closed to others
// (mode 0700), through the home's one owner before the editor is opened, and never the file: none is there unless
// the editor wrote one; a folder already there is kept as it is.
func TestPreferencesEditMakesOnlyItsFolderClosedToOthers(t *testing.T) {
	home := t.TempDir()
	files, err := system.Folder(home)
	if err != nil {
		t.Fatal(err)
	}
	folder := filepath.Join(home, ".config/spwn-next")
	file := filepath.Join(folder, "preferences.yaml")
	prepare := func(ctx context.Context) error { return host.Home(home, files).Private(ctx, ".config/spwn-next") }
	var asked [][]string
	var edited []string
	person := seat{here: true, asked: &[]string{}, edited: &edited}
	edit := func() {
		t.Helper()
		exit, _, errs := seatedMaking(t, person, unnamedMac{asked: &asked}, file, prepare, "preferences", "edit")
		if exit != 0 || errs != "" {
			t.Fatalf("exit %d, err %q", exit, errs)
		}
		info, err := os.Stat(folder)
		if err != nil || !info.IsDir() || info.Mode().Perm() != 0o700 {
			t.Fatalf("folder: %v, %v", info, err)
		}
		if _, err := os.Stat(file); !os.IsNotExist(err) {
			t.Errorf("a preferences file is there: %v", err)
		}
	}
	edit()
	edit()
	if len(edited) != 2 {
		t.Errorf("opened %v", edited)
	}
}

// invariant: `init` with no name on a Mac that has none asks the person at this terminal the name, once, by the help
// of its input, and is asked again with it; with no person here, or nothing typed, the refusal stands, naming
// `--name`, and nothing is asked again.
func TestInitAsksTheNameOnlyAtATerminal(t *testing.T) {
	for _, c := range []struct {
		person seat
		exit   int
		out    string
		asks   int
		calls  int
	}{
		{seat{here: true, answer: "macbook"}, 0, "init --name macbook\n", 1, 2},
		{seat{here: true, answer: ""}, 2, "", 1, 1},
		{seat{}, 2, "", 0, 1},
	} {
		var asked [][]string
		var questions []string
		c.person.asked, c.person.edited = &questions, &[]string{}
		exit, out, errs := seated(t, c.person, unnamedMac{asked: &asked}, "", "init")
		if exit != c.exit || out != c.out || len(questions) != c.asks || len(asked) != c.calls {
			t.Errorf("here %v, typed %q: exit %d, out %q, err %q, asked %v, calls %v", c.person.here, c.person.answer, exit, out, errs, questions, asked)
		}
		if c.exit != 0 && !strings.Contains(errs, unnamed.Repair) {
			t.Errorf("here %v: the refusal does not name --name: %q", c.person.here, errs)
		}
		if c.asks == 1 && questions[0] != "name: the name of this Mac, as other devices will see it" {
			t.Errorf("asked %q", questions[0])
		}
	}
}
