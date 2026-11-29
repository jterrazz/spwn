package specs_test

import (
	"bytes"
	"context"
	"strings"
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/machine/engine"
	"spwn.sh/core/machine/machine/standin"
	"spwn.sh/extensions/example"
)

func run(t *testing.T, world engine.World, extensions []extension.Extension, args ...string) (int, string, string) {
	t.Helper()
	core, err := engine.Compose(world, extensions...)
	if err != nil {
		t.Fatal(err)
	}
	var stdout, stderr bytes.Buffer
	program := command.Program{Name: "spwn-next", Calls: core.Calls, Out: &stdout, Err: &stderr}
	return int(program.Run(context.Background(), args)), stdout.String(), stderr.String()
}

func world(t *testing.T) engine.World {
	return engine.World{
		Hypervisor: standin.Hypervisor(t, map[string]string{"dev": "running", "lab": "stopped"}, map[string]string{"motd": "echo welcome\n"}),
		Project:    t.TempDir(),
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
		{[]string{"engine", "extensions", "--json"}, 0, `{"api":0,"extensions":[]}` + "\n"},
		{[]string{"overview", "read", "dev", "--json"}, 0, `{"machine":"dev","findings":[]}` + "\n"},
	} {
		if exit, stdout, stderr := run(t, alone, nil, step.args...); exit != step.exit || stdout != step.stdout || stderr != "" {
			t.Errorf("%v: exit %d, stdout %q, stderr %q", step.args, exit, stdout, stderr)
		}
	}
}

// invariant: every concept of the API reaches the brick that owns it, proved with the specimen extension alone: its
// tab on the machine, its call, its check in the overview, its key in a Machinefile, its setting, its entry.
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
			`{"api":0,"extensions":[{"name":"example","summary":"The smallest extension that gives one of everything.","grants":["run-on-machine"],"kinds":["greeting"],"calls":["example.read"],"keys":["example"],"settings":["example-mode"],"tabs":[{"id":"example","title":"Example","display":"example","call":"example.read"}],"checks":["welcomed"]}]}` + "\n", ""},
		{"a call, run on the machine, with an entry it ships", []string{"example", "read", "dev"}, 0, "machine: dev\ngreeting: hello\nanswer: welcome\n", ""},
		{"a check, read by the overview", []string{"overview", "read", "dev"}, 0, "machine: dev\n", ""},
		{"a setting, set by the core", []string{"setting", "set", "dev", "example-mode", "on"}, 0, "machine: dev\nname: example-mode\nvalue: on\neffect: say the word of welcome\n", ""},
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
	twice.Name, twice.Calls, twice.Tabs, twice.Kinds, twice.Settings = "second", nil, nil, nil, nil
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
	} {
		if _, err := engine.Compose(engine.World{}, refused.extensions...); err == nil || err.Error() != refused.says {
			t.Errorf("%s: got %v, want %s", refused.breaks, err, refused.says)
		}
	}
}

// invariant: a handler reaches a machine only as far as its extension's grants: a command run without the grant is
// refused by the handle, and the machine never hears of it.
func TestAReachThatIsNotGrantedIsRefused(t *testing.T) {
	reaching := example.Extension()
	reaching.Grants, reaching.Keys, reaching.Settings = nil, nil, nil
	exit, _, stderr := run(t, world(t), []extension.Extension{reaching}, "example", "read", "dev")
	if exit != 1 || !strings.Contains(stderr, "extension.not-granted: example: run-on-machine") {
		t.Errorf("exit %d, stderr %q", exit, stderr)
	}
}
