package specs_test

import (
	"bytes"
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/effect"
	"spwn.sh/core/machine/engine"
	"spwn.sh/core/machine/engine/internal/infrastructure/fake"
	"spwn.sh/core/machine/machine/standin"
	"spwn.sh/extensions/example"
)

// value: where a proof runs the core: a project folder of its own, a configuration held in memory whose one
// variable names the stand-in of the program that runs the machines, and a clock that starts at the first second and
// moves on a minute each time it is read.
type bench struct {
	source fake.Configuration
	clock  *fake.Clock
	world  engine.World
}

func run(t *testing.T, on bench, extensions []extension.Extension, args ...string) (int, string, string) {
	t.Helper()
	core, err := engine.Over(on.source, on.clock, on.world, extensions...)
	if err != nil {
		t.Fatal(err)
	}
	var stdout, stderr bytes.Buffer
	program := command.Program{Name: "spwn", Calls: core.Calls, Out: &stdout, Err: &stderr}
	return int(program.Run(context.Background(), args)), stdout.String(), stderr.String()
}

func world(t *testing.T) bench {
	hypervisor := standin.Hypervisor(t, map[string]string{"dev": "running", "lab": "stopped"}, map[string]string{"motd": "echo welcome\n"})
	return bench{
		source: fake.Configuration{Variables: map[string]string{"SPWN_ENGINE_HYPERVISOR": hypervisor}},
		clock:  &fake.Clock{At: time.Unix(0, 0), Step: time.Minute},
		world: engine.World{Project: t.TempDir(), Effects: []effect.Effect{mode}},
	}
}

// value: an effect of the proofs, as a plugin of the store gives one, under a name the core has never heard of.
var mode = effect.Effect{
	Name:    "example-mode",
	Summary: "Whether the machine says its word of welcome.",
	Set: func(value string) ([]effect.Step, error) {
		if value != "on" {
			return nil, errors.New("it is `on`")
		}
		return []effect.Step{{Does: "say the word of welcome", Run: []string{"motd"}}}, nil
	},
	Undo: []effect.Step{{Does: "say it one last time", Run: []string{"motd"}}},
}

// invariant: the configuration is read once and whole: a value of another kind refuses the program before any call
// runs, in a sentence that names the key and the variable.
func TestAWrongConfigurationRefusesTheProgram(t *testing.T) {
	on := world(t)
	on.source.Sections = map[string]map[string]string{"engine": {"colour": "red"}}
	if _, err := engine.Over(on.source, on.clock, on.world); err == nil || err.Error() != "configuration.refused: the file sets `engine.colour`, a key its section does not declare" {
		t.Errorf("a key nothing declares: got %v", err)
	}
	clash := example.Extension()
	clash.Configuration.Keys[0].Name = "example"
	want := "extension.refused: example: the configuration key example has the name of the key example given by example: how the program runs is not what a machine should be"
	if _, err := engine.Over(on.source, on.clock, on.world, clash); err == nil || err.Error() != want {
		t.Errorf("a configuration key named like a key of a Machinefile: got %v", err)
	}
}

// invariant: each unit is handed its own section and no other, a value crosses to a host through the contract, and
// a secret never does: it says that it is set, and its value is in no stream.
func TestTheConfigurationCrossesThroughTheContractAndASecretNeverDoes(t *testing.T) {
	on := world(t)
	on.source.Variables["SPWN_EXAMPLE_WORD"] = "bonjour"
	on.source.Variables["SPWN_EXAMPLE_TOKEN"] = "s3cret-value"
	hypervisor := on.source.Variables["SPWN_ENGINE_HYPERVISOR"]
	exit, stdout, stderr := run(t, on, []extension.Extension{example.Extension()}, "engine", "configuration", "--json")
	want := `{"sections":[` +
		`{"name":"engine","summary":"How the Machine core runs.","keys":[{"name":"hypervisor","kind":"text","value":"` + hypervisor + `","variable":"SPWN_ENGINE_HYPERVISOR","secret":false,"summary":"the program that runs the machines, a name of the PATH or a path"}]},` +
		`{"name":"example","summary":"How the specimen runs.","keys":[` +
		`{"name":"word","kind":"text","value":"bonjour","variable":"SPWN_EXAMPLE_WORD","secret":false,"summary":"the word the specimen says beside the machine's own"},` +
		`{"name":"token","kind":"text","value":"(set)","variable":"SPWN_EXAMPLE_TOKEN","secret":true,"summary":"a secret the specimen holds and never shows"}]}]}` + "\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Errorf("exit %d\n stdout %s\n   want %s\n stderr %q", exit, stdout, want, stderr)
	}
	exit, stdout, stderr = run(t, on, []extension.Extension{example.Extension()}, "example", "read", "dev")
	if exit != 0 || stdout != "machine: dev\ngreeting: hello\nanswer: welcome\nword: bonjour\n" || strings.Contains(stdout+stderr, "s3cret-value") {
		t.Errorf("the specimen read with its own section: exit %d, stdout %q, stderr %q", exit, stdout, stderr)
	}
}

// invariant: the core alone is whole: with no extension it composes, shows its own tab through the API, and lists
// nothing.
func TestTheCoreComposesWithNoExtension(t *testing.T) {
	alone := world(t)
	for _, step := range []struct {
		args   []string
		exit   int
		stdout string
	}{
		{[]string{"machine", "read", "dev", "--json"}, 0, `{"name":"dev","state":"running","tabs":[{"id":"overview","title":"Overview","display":"overview","call":"overview.read"}]}` + "\n"},
		{[]string{"engine", "extensions", "--json"}, 0, `{"api":2,"extensions":[]}` + "\n"},
		{[]string{"overview", "read", "dev", "--json"}, 0, `{"machine":"dev","findings":[]}` + "\n"},
		{[]string{"overview", "glance", "dev", "--json"}, 0, `{"machine":"dev","lines":[]}` + "\n"},
		{[]string{"engine", "beat", "dev", "--json"}, 0, `{"machine":"dev","jobs":[]}` + "\n"},
	} {
		if exit, stdout, stderr := run(t, alone, nil, step.args...); exit != step.exit || stdout != step.stdout || stderr != "" {
			t.Errorf("%v: exit %d, stdout %q, stderr %q", step.args, exit, stdout, stderr)
		}
	}
}

// invariant: every concept of the API reaches the brick that owns it, proved with the specimen extension alone: its
// tab on the machine, its call, its check in the overview, its key in a Machinefile, its entry; and the effect of a plugin reaches the brick of settings.
func TestEveryConceptOfTheSpecimenReachesItsOwner(t *testing.T) {
	with := world(t)
	specimen := []extension.Extension{example.Extension()}
	for _, step := range []struct {
		does   string
		args   []string
		exit   int
		stdout string
		stderr string
	}{
		{"a tab, after the core's own", []string{"machine", "read", "dev", "--json"}, 0,
			`{"name":"dev","state":"running","tabs":[{"id":"overview","title":"Overview","display":"overview","call":"overview.read"},{"id":"example","title":"Example","display":"example","call":"example.read"}]}` + "\n", ""},
		{"what the build holds", []string{"engine", "extensions", "--json"}, 0,
			`{"api":2,"extensions":[{"name":"example","summary":"The smallest extension that gives one of everything.","status":"living","grants":["run-on-machine"],"kinds":["greeting"],"calls":["example.read"],"keys":["example"],"tabs":[{"id":"example","title":"Example","display":"example","call":"example.read"}],"checks":["welcomed"],"glances":["greeted"],"jobs":["greet"],"histories":["greetings"]}]}` + "\n", ""},
			{"a glance, before any beat of the clock", []string{"overview", "glance", "dev"}, 0, "machine: dev\ngreeted  Example  never greeted\n", ""},
			{"a job, told the time by the core", []string{"engine", "beat", "dev"}, 0, "machine: dev\nexample.greet\n", ""},
			{"the clock beats again", []string{"engine", "beat", "dev"}, 0, "machine: dev\nexample.greet\n", ""},
			{"and a third time", []string{"engine", "beat", "dev"}, 0, "machine: dev\nexample.greet\n", ""},
			{"a history, kept by the core no longer than it was declared, read by a glance", []string{"overview", "glance", "dev", "--json"}, 0,
				`{"machine":"dev","lines":[{"glance":"greeted","title":"Example","says":"2 greetings kept, the last at 1970-01-01T00:02:00Z"}]}` + "\n", ""},
			{"a beat on a machine this host does not have", []string{"engine", "beat", "ghost"}, 2, "",
				"error: extension.no-machine: ghost\n  this host has no machine of that name\n  repair: run `machine list` to read the names\n"},
		{"a call, run on the machine, with an entry it ships", []string{"example", "read", "dev"}, 0, "machine: dev\ngreeting: hello\nanswer: welcome\nword: welcome\n", ""},
		{"a check, read by the overview", []string{"overview", "read", "dev"}, 0, "machine: dev\n", ""},
		{"the effect of a plugin of the store, set by the core", []string{"setting", "set", "dev", "example-mode", "on"}, 0, "machine: dev\nname: example-mode\nvalue: on\neffect: say the word of welcome\n", ""},
		{"a machine this host does not have", []string{"example", "read", "ghost"}, 2, "",
			"error: extension.no-machine: ghost\n  this host has no machine of that name\n  repair: run `machine list` to read the names\n"},
		{"a machine that is stopped", []string{"example", "read", "lab"}, 1, "",
			"error: example.unanswered: lab: extension.machine-unreachable: lab: machine.not-running: lab\n  the machine did not answer the specimen\n  repair: check that the machine is running, then read again\n"},
	} {
		if exit, stdout, stderr := run(t, with, specimen, step.args...); exit != step.exit || stdout != step.stdout || stderr != step.stderr {
			t.Errorf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", step.does, exit, step.exit, stdout, step.stdout, stderr, step.stderr)
		}
	}
}

// invariant: what the core cannot hold is refused when the program is composed, never when a person runs a call:
// a grant not declared, a name taken, a call outside its extension's name.
func TestWhatTheCoreCannotHoldIsRefusedAtComposition(t *testing.T) {
	ungranted := example.Extension()
	ungranted.Grants = nil
	twice := example.Extension()
	twice.Name, twice.Calls, twice.Tabs, twice.Kinds = "second", nil, nil, nil
	stranger := example.Extension()
	stranger.Name = "stranger"
	for _, refused := range []struct {
		breaks     string
		extensions []extension.Extension
		says       string
	}{
		{"a key whose extension did not declare the grant its steps need", []extension.Extension{ungranted},
			"extension.refused: example: the key example needs the grant run-on-machine: its steps run on the machine"},
		{"a key two extensions give", []extension.Extension{example.Extension(), twice},
			"extension.refused: second: the key example is already given by example"},
		{"a call named outside its extension", []extension.Extension{stranger},
			"extension.refused: stranger: the call example.read is not named stranger.<verb>"},
		{"a tab no call of its extension answers", []extension.Extension{{Name: "shadow", Summary: "It shows a place nothing answers.", Tabs: []extension.Tab{{ID: "shadow", Title: "Shadow", Answers: "", Display: "shadow"}}}},
			"extension.refused: shadow: the tab shadow is answered by \"\", which is no call of the extension"},
		{"a history that keeps nothing", []extension.Extension{{Name: "hollow", Summary: "It remembers nothing.", Histories: []extension.History{{Name: "notes"}}}},
			"extension.refused: hollow: the history \"notes\" has no name, or keeps nothing"},
	} {
		if _, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{}, refused.extensions...); err == nil || err.Error() != refused.says {
			t.Errorf("%s: got %v, want %s", refused.breaks, err, refused.says)
		}
	}
}

// invariant: a handler reaches a machine only as far as its extension's grants: a command run without the grant is
// refused by the handle, and the machine never hears of it.
func TestAReachThatIsNotGrantedIsRefused(t *testing.T) {
	reaching := example.Extension()
	reaching.Grants, reaching.Keys = nil, nil
	exit, _, stderr := run(t, world(t), []extension.Extension{reaching}, "example", "read", "dev")
	if exit != 1 || !strings.Contains(stderr, "extension.not-granted: example: run-on-machine") {
		t.Errorf("exit %d, stderr %q", exit, stderr)
	}
	forgetful := example.Extension()
	forgetful.Histories = nil
	exit, _, stderr = run(t, world(t), []extension.Extension{forgetful}, "engine", "beat", "dev")
	if exit != 1 || !strings.Contains(stderr, "engine.job-failed: example.greet: extension.not-granted: example: the history greetings") {
		t.Errorf("a history it did not declare: exit %d, stderr %q", exit, stderr)
	}
}
