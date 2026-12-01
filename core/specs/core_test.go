package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
	mac "spwn.sh/core/machine/machine/specs/replaced"
	"spwn.sh/core/plugin"
	"spwn.sh/extensions/example"
)

// value: where a proof runs the core: a project folder of its own on a computer that is no Mac, whatever system the
// proof runs on, a configuration held in memory whose one variable names the stand-in of the program that runs the
// machines, and a clock that starts at the first second and moves on a minute each time it is read; and the folder of
// the program's memory, opened for each command as the engine opens it.
type bench struct {
	source fake.Configuration
	clock  *fake.Clock
	world  core.World
	memory string
}

func run(t *testing.T, on bench, extensions []extension.Extension, args ...string) (int, string, string) {
	t.Helper()
	core, err := core.Over(on.source, on.clock, on.world, extensions...)
	if err != nil {
		t.Fatal(err)
	}
	t.Chdir(on.memory)
	folder, err := os.Open(on.memory)
	if err != nil {
		t.Fatal(err)
	}
	defer folder.Close()
	closed, err := core.Remember(context.Background(), int(folder.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	defer closed()
	exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), args)
	return int(exit), answered, refused
}

func world(t *testing.T) bench {
	home := t.TempDir()
	released := mac.Programs(t, home, map[string]string{"dev": "running", "lab": "stopped"}, map[string]string{"motd": "echo welcome\n"})
	return bench{
		source: fake.Configuration{Variables: map[string]string{"PATH": released + ":/usr/bin:/bin", "HOME": home}},
		clock:  &fake.Clock{At: time.Unix(0, 0), Step: time.Minute},
		world:  core.World{Project: t.TempDir(), Effects: []plugin.Effect{mode}, Computer: core.NoMac, ProvedSSH: true},
		memory: t.TempDir(),
	}
}

// value: a store a primitive of the proofs keeps, under the name the book of a history of `taken` would take.
var taken = record.Declare("taken.notes", record.Refillable, schema.Document[struct{}]{Kind: "note", Address: "core/specs", Root: schema.Object("a note", "A note a primitive keeps.", func(*struct{}, *schema.Fields) {})})

// value: an effect of the proofs, as a plugin of the store gives one, under a name the core has never heard of.
var mode = plugin.Effect{
	Name:    "example-mode",
	Summary: "Whether the machine says its word of welcome.",
	Set: func(value string) ([]plugin.Step, error) {
		if value != "on" {
			return nil, errors.New("it is `on`")
		}
		return []plugin.Step{plugin.Writes("say the word of welcome", []string{"motd"})}, nil
	},
	Undo: []plugin.Step{plugin.Writes("say it one last time", []string{"motd"})},
}

// invariant: the configuration is read once and whole: a value of another kind refuses the program before any call
// runs, in a sentence that names the key and the variable.
func TestAWrongConfigurationRefusesTheProgram(t *testing.T) {
	on := world(t)
	on.source.Sections = map[string]map[string]string{"engine": {"colour": "red"}}
	if _, err := core.Over(on.source, on.clock, on.world); err == nil || err.Error() != "configuration.refused: the file has a section `engine`, which no unit of this build declares" {
		t.Errorf("a section nothing declares: got %v", err)
	}
	on.source.Sections = map[string]map[string]string{"example": {"colour": "red"}}
	if _, err := core.Over(on.source, on.clock, on.world, example.Extension()); err == nil || err.Error() != "configuration.refused: the file sets `example.colour`, a key its section does not declare" {
		t.Errorf("a key nothing declares: got %v", err)
	}
	on.source.Sections = nil
	clash := example.Extension()
	clash.Configuration.Keys[0].Name = "example"
	want := "extension.refused: example: the configuration key example has the name of the key example given by example: how the program runs is not what a machine should be"
	if _, err := core.Over(on.source, on.clock, on.world, clash); err == nil || err.Error() != want {
		t.Errorf("a configuration key named like a key of a Machinefile: got %v", err)
	}
}

// invariant: each unit is handed its own section and no other, a value crosses to a host through the contract, and
// a secret never does: it says that it is set, and its value is in no stream.
func TestTheConfigurationCrossesThroughTheContractAndASecretNeverDoes(t *testing.T) {
	on := world(t)
	on.source.Variables["SPWN_EXAMPLE_WORD"] = "bonjour"
	on.source.Variables["SPWN_EXAMPLE_TOKEN"] = "s3cret-value"
	exit, stdout, stderr := run(t, on, []extension.Extension{example.Extension()}, "configuration", "show")
	want := `{"sections":[` +
		`{"name":"example","summary":"How the specimen runs.","keys":[` +
		`{"name":"word","kind":"text","value":"bonjour","variable":"SPWN_EXAMPLE_WORD","secret":false,"summary":"the word the specimen says beside the machine's own"},` +
		`{"name":"token","kind":"text","value":"(set)","variable":"SPWN_EXAMPLE_TOKEN","secret":true,"summary":"a secret the specimen holds and never shows"}]},` +
		`{"name":"upgrade","summary":"How Spwn learns of a newer version of itself.","keys":[` +
		`{"name":"ask","kind":"yes-or-no","value":"true","variable":"SPWN_UPGRADE_ASK","secret":false,"summary":"whether Spwn may ask the page of its releases for a newer version of itself; false keeps it from ever asking"}]},` +
		`{"name":"machines","summary":"What runs the machines of this Mac.","keys":[` +
		`{"name":"hypervisor","kind":"text","value":"released","variable":"SPWN_MACHINES_HYPERVISOR","secret":false,"summary":"what runs the machines: released, the released Spwn's, read only; tart, the engine's own, only in an account whose owner made ~/.config/spwn-next/own-machines"}]}]}` + "\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Errorf("exit %d\n stdout %s\n   want %s\n stderr %q", exit, stdout, want, stderr)
	}
	exit, stdout, stderr = run(t, on, []extension.Extension{example.Extension()}, "example", "read", "--on", "dev")
	if exit != 0 || stdout != `{"machine":"dev","greeting":"hello","answer":"welcome","word":"bonjour"}`+"\n" || strings.Contains(stdout+stderr, "s3cret-value") {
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
		{[]string{"machines", "show", "dev"}, 0, `{"name":"dev","state":"running","pages":[{"id":"overview","title":"Overview","icon":"grid","order":1,"pattern":"dashboard","call":"overview.read"},{"id":"machinefile","title":"Machinefile","icon":"checklist","order":2,"pattern":"object","call":"machinefile.plan"}]}` + "\n"},
		{[]string{"extensions", "list"}, 0, `{"api":31,"extensions":[]}` + "\n"},
		{[]string{"overview", "read", "--on", "dev"}, 0, `{"machine":"dev","needs":[],"lines":[]}` + "\n"},
		{[]string{"overview", "brief", "--on", "dev"}, 0, `{"machine":"dev","lines":[]}` + "\n"},
		{[]string{"engine", "beat", "dev"}, 0, `{"machine":"dev","jobs":["machinefile.nightly"]}` + "\n"},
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
	owned := filepath.Join(with.world.Project, "example.owned")
	if err := os.WriteFile(owned, []byte("kept by the specimen\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, step := range []struct {
		does   string
		args   []string
		exit   int
		stdout string
		stderr string
	}{
		{"a page of blocks, after the core's own", []string{"machines", "show", "dev"}, 0,
			`{"name":"dev","state":"running","pages":[{"id":"overview","title":"Overview","icon":"grid","order":1,"pattern":"dashboard","call":"overview.read"},{"id":"machinefile","title":"Machinefile","icon":"checklist","order":2,"pattern":"object","call":"machinefile.plan"},{"id":"example","title":"Example","icon":"plug","order":7,"pattern":"table","call":"example.read"}]}` + "\n", ""},
		{"what the build holds", []string{"extensions", "list"}, 0,
			`{"api":31,"extensions":[{"name":"example","summary":"The smallest extension that gives one of everything.","status":"living","grants":["run-on-machine"],"kinds":["greeting"],"calls":["example.read"],"keys":["example"],"pages":[{"id":"example","title":"Example","icon":"plug","order":7,"pattern":"table","call":"example.read"}],"checks":["welcomed"],"jobs":["greet"],"histories":["greetings"]}]}` + "\n", ""},
		{"the line of its page, before any beat of the clock", []string{"overview", "brief", "--on", "dev"}, 0, `{"machine":"dev","lines":[{"page":"example","title":"Example","says":"never greeted"}]}` + "\n", ""},
		{"a job, told the time by the core", []string{"engine", "beat", "dev"}, 0, `{"machine":"dev","jobs":["machinefile.nightly","example.greet"]}` + "\n", ""},
		{"the clock beats again", []string{"engine", "beat", "dev"}, 0, `{"machine":"dev","jobs":["machinefile.nightly","example.greet"]}` + "\n", ""},
		{"and a third time", []string{"engine", "beat", "dev"}, 0, `{"machine":"dev","jobs":["machinefile.nightly","example.greet"]}` + "\n", ""},
		{"a history, kept by the core no longer than it was declared, read by the line of a page", []string{"overview", "brief", "--on", "dev"}, 0,
			`{"machine":"dev","lines":[{"page":"example","title":"Example","says":"2 greetings kept, the last at 1970-01-01T00:02:00Z"}]}` + "\n", ""},
		{"that history, a book of the memory named for its part, one row a machine", []string{"memory", "dump", "--store", "example.greetings"}, 0,
			`{"rows":[{"store":"example.greetings","key":"dev","document":"{\"kind\":\"history\",\"documents\":[\"{\\\"at\\\":\\\"1970-01-01T00:01:00Z\\\"}\",\"{\\\"at\\\":\\\"1970-01-01T00:02:00Z\\\"}\"]}"}]}` + "\n", ""},
		{"the extension turned off on that machine", []string{"extensions", "off", "example", "--machine", "dev"}, 0, `{"extension":"example","machine":"dev","on":false}` + "\n", ""},
		{"which deletes nothing it holds: its history is the same row", []string{"memory", "dump", "--store", "example.greetings"}, 0,
			`{"rows":[{"store":"example.greetings","key":"dev","document":"{\"kind\":\"history\",\"documents\":[\"{\\\"at\\\":\\\"1970-01-01T00:01:00Z\\\"}\",\"{\\\"at\\\":\\\"1970-01-01T00:02:00Z\\\"}\"]}"}]}` + "\n", ""},
		{"and turned on again", []string{"extensions", "on", "example", "--machine", "dev"}, 0, `{"extension":"example","machine":"dev","on":true}` + "\n", ""},
		{"a beat on a machine this host does not have", []string{"engine", "beat", "ghost"}, 2, "", "extension.no-machine: ghost"},
		{"a call, run on the machine, with an entry it ships", []string{"example", "read", "--on", "dev"}, 0, `{"machine":"dev","greeting":"hello","answer":"welcome","word":"welcome"}` + "\n", ""},
		{"a check, read by the needs brick for the overview, beside the line of its page", []string{"overview", "read", "--on", "dev"}, 0,
			`{"machine":"dev","needs":[],"lines":[{"page":"example","title":"Example","says":"2 greetings kept, the last at 1970-01-01T00:02:00Z"}]}` + "\n", ""},
		{"the effect of a plugin of the store, a setting the core knows", []string{"settings", "show", "--on", "dev", "example-mode"}, 2, "", "settings.not-set: example-mode"},
		{"and set on the machine the released Spwn runs, refused before it runs", []string{"settings", "set", "--on", "dev", "example-mode", "on"}, 2, "", "extension.released: settings.set"},
		{"a machine this host does not have", []string{"example", "read", "--on", "ghost"}, 2, "", "extension.no-machine: ghost"},
		{"a machine that is stopped", []string{"example", "read", "--on", "lab"}, 1, "",
			"example.unanswered: lab: extension.machine-unreachable: lab: machine.not-running: lab"},
	} {
		if exit, stdout, stderr := run(t, with, specimen, step.args...); exit != step.exit || stdout != step.stdout || stderr != step.stderr {
			t.Errorf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", step.does, exit, step.exit, stdout, step.stdout, stderr, step.stderr)
		}
		if strings.HasPrefix(step.does, "which deletes nothing") {
			if kept, err := os.ReadFile(owned); err != nil || string(kept) != "kept by the specimen\n" {
				t.Errorf("a file the specimen owns, after off: %q, %v", kept, err)
			}
		}
	}
}

// invariant: whether this computer is a Mac, listed first among its machines as This Mac, is what the world the core
// is handed says, whatever system the proof runs on.
func TestThisMacIsListedWhereTheWorldSaysThisComputerIsOne(t *testing.T) {
	for _, step := range []struct {
		computer core.Computer
		stdout   string
	}{
		{core.AMac, `{"machines":[{"name":"This Mac","state":"running"},{"name":"dev","state":"running"},{"name":"lab","state":"stopped"}]}` + "\n"},
		{core.NoMac, `{"machines":[{"name":"dev","state":"running"},{"name":"lab","state":"stopped"}]}` + "\n"},
	} {
		on := world(t)
		on.world.Computer = step.computer
		if exit, stdout, stderr := run(t, on, nil, "machines", "list"); exit != 0 || stdout != step.stdout || stderr != "" {
			t.Errorf("computer %d:\n exit %d\n stdout %s\n   want %s\n stderr %q", step.computer, exit, stdout, step.stdout, stderr)
		}
	}
}

// invariant: no configuration says whether this computer is a Mac: `SPWN_MACHINES_THIS_MAC` is read as no word at
// all, so it neither invents a This Mac nor hides one.
func TestTheVariableNeverSaysWhetherThisComputerIsAMac(t *testing.T) {
	for _, step := range []struct {
		computer core.Computer
		variable string
		stdout   string
	}{
		{core.NoMac, "true", `{"machines":[{"name":"dev","state":"running"},{"name":"lab","state":"stopped"}]}` + "\n"},
		{core.AMac, "false", `{"machines":[{"name":"This Mac","state":"running"},{"name":"dev","state":"running"},{"name":"lab","state":"stopped"}]}` + "\n"},
	} {
		on := world(t)
		on.world.Computer = step.computer
		on.source.Variables["SPWN_MACHINES_THIS_MAC"] = step.variable
		if exit, stdout, stderr := run(t, on, nil, "machines", "list"); exit != 0 || stdout != step.stdout || stderr != "" {
			t.Errorf("SPWN_MACHINES_THIS_MAC=%s:\n exit %d\n stdout %s\n   want %s\n stderr %q", step.variable, exit, stdout, step.stdout, stderr)
		}
	}
}

// invariant: a page of blocks is read through the call its part declared, and the tree is built from what the parts
// gave: the specimen's page is an entry of the place of each machine, named once, and reading that name asks the
// machine, hands the answer to the presenter and answers the document; a machine that does not answer is the state
// `unread`, with the code and the sentence of the part. What needs the owner is every check read on every machine,
// the tree counts it beside the machine and in the inbox, and the core's own page of that machine says it.
func TestAPageOfBlocksIsReadThroughItsCallAndTheTreeNamesIt(t *testing.T) {
	with := world(t)
	specimen := []extension.Extension{example.Extension()}
	dev := `{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"}`
	lab := `{"label":"lab","mark":"machine","nested":false,"note":{"amount":{"unit":"count","value":1},"urgent":true},"page":"machine/lab"}`
	every := `{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/overview"},{"label":"Example","mark":"plug","nested":false,"page":"machine/example"}],"title":"Extensions"}`
	workforce := `[{"entries":[{"label":"Agents","mark":"agent","nested":false,"page":"agent/agents"},{"label":"Teams","mark":"team","nested":false,"page":"agent/teams"},{"label":"Sandboxes","mark":"globe","nested":false,"page":"agent/sandboxes"}],"title":"Workforce"}]`
	work := `[{"entries":[{"label":"Projects","mark":"folder","nested":false,"page":"os/projects"},{"label":"Workflows","mark":"flow","nested":false,"page":"os/workflows"}],"title":"Work"}]`
	lists := `{"page":"agent/agents","title":"Agents"},{"page":"agent/teams","title":"Teams"},{"page":"agent/sandboxes","title":"Sandboxes"},{"page":"os/projects","title":"Projects"},{"page":"os/workflows","title":"Workflows"}`
	welcomed := `[{"kind":"named","label":"dev","mark":"blue","nested":false,"opens":"machine/dev"},{"kind":"text","quiet":false,"text":"welcome"}]`
	for _, step := range []struct {
		does   string
		args   []string
		stdout string
	}{
		{"the tree, a place per machine, the core's page before the specimen's, the stopped machine counted in the inbox, and the lists of the Agent and OS spaces", []string{"navigation", "read"},
			`{"agent":` + workforce + `,"inbox":{"needs":[` + lab + `],"waits":[]},"machine":[{"entries":[` + dev + `,` + lab + `],"title":"Machines"},` + every + `],"os":` + work + `,"places":[` +
				`{"back":{"label":"Machines","page":"machine/overview"},"entry":` + dev + `,"groups":[{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/dev/overview"},{"label":"Machinefile","mark":"checklist","nested":false,"page":"machine/dev/machinefile"},{"label":"Example","mark":"plug","nested":false,"page":"machine/dev/example"}]}]},` +
				`{"back":{"label":"Machines","page":"machine/overview"},"entry":` + lab + `,"groups":[{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/lab/overview"},{"label":"Machinefile","mark":"checklist","nested":false,"page":"machine/lab/machinefile"},{"label":"Example","mark":"plug","nested":false,"page":"machine/lab/example"}]}]}],` +
				`"waiting":{"inbox":1,"settings":0}}` + "\n"},
		{"what needs the owner, every check on every machine, ranked and counted", []string{"needs", "list"},
			`{"needs":[` +
				`{"id":"bb2316e6","from":"This Mac","machine":"lab","check":"welcomed","tone":"warn","says":"this check could not be read: the machine could not be reached, so nothing was asked of it","repair":"list what needs you again, and report the check if it stays unread","unread":true,"cleared":false}],` +
				`"counts":[{"machine":"dev","needs":0},{"machine":"lab","needs":1}]}` + "\n"},
		{"the pages that can be read", []string{"pages", "list"},
			`{"pages":[{"page":"machine/overview","title":"Overview"},{"page":"machine/example","title":"Example"},` + lists + `,{"page":"machine/dev","title":"dev"},{"page":"machine/dev/overview","title":"Overview"},{"page":"machine/dev/machinefile","title":"Machinefile"},{"page":"machine/dev/example","title":"Example"},{"page":"machine/lab","title":"lab"},{"page":"machine/lab/overview","title":"Overview"},{"page":"machine/lab/machinefile","title":"Machinefile"},{"page":"machine/lab/example","title":"Example"}]}` + "\n"},
		{"the page of the specimen over every machine: one row each, the stopped one saying why", []string{"pages", "read", "machine/example"},
			`{"document":{"blocks":[{"kind":"table","columns":["Machine","Word"],"none":"No machine is listed.","rows":[` + welcomed + `,` +
				`[{"kind":"named","label":"lab","mark":"blue","nested":false,"opens":"machine/lab"},{"kind":"text","quiet":true,"text":"the machine did not answer the specimen"}]],` +
				`"title":"Welcome"}],"says":"The word of welcome of every machine."},"kept":false,"state":"read"}` + "\n"},
		{"the same page over the one machine its scope names", []string{"pages", "read", "machine/example", "--scope", "dev"},
			`{"document":{"blocks":[{"kind":"table","columns":["Machine","Word"],"none":"No machine is listed.","rows":[` + welcomed + `],` +
				`"title":"Welcome"}],"says":"The word of welcome of every machine."},"kept":false,"state":"read"}` + "\n"},
		{"the core's own page of the stopped machine, which says the need its check could not be read", []string{"pages", "read", "machine/lab/overview"},
			`{"document":{"blocks":[` +
				`{"kind":"notice","detail":"list what needs you again, and report the check if it stays unread","title":"this check could not be read: the machine could not be reached, so nothing was asked of it","tone":"warn"},` +
				`{"kind":"briefs","briefs":[{"says":"never greeted","title":"Example"}],"none":"No page says anything of lab yet."}],` +
				`"says":"lab · 1 thing needs you"},"kept":false,"state":"read"}` + "\n"},
		{"the page of the specimen, read on the machine and folded by its presenter", []string{"pages", "read", "machine/dev/example"},
			`{"document":{"blocks":[{"kind":"notice","detail":"welcome","title":"Welcome","tone":"plain"}],"says":"The word of welcome of a machine."},"kept":false,"state":"read"}` + "\n"},
		{"the same page of a machine that is stopped", []string{"pages", "read", "machine/lab/example"},
			`{"marked":"example.unanswered","why":"the machine did not answer the specimen","state":"unread"}` + "\n"},
		{"a name this build did not write", []string{"pages", "read", "machine/dev/moon"},
			`{"state":"absent"}` + "\n"},
	} {
		if exit, stdout, stderr := run(t, with, specimen, step.args...); exit != 0 || stdout != step.stdout || stderr != "" {
			t.Errorf("%s:\n exit %d\n stdout %s\n   want %s\n stderr %q", step.does, exit, stdout, step.stdout, stderr)
		}
	}
}

// invariant: a document that its pattern does not hold reaches no face: the read of the page fails by its declared
// code, in a sentence, and answers nothing.
func TestAPageItsPatternDoesNotHoldReachesNoFace(t *testing.T) {
	astray := example.Extension()
	astray.Pages[0].Blocks = func(json.RawMessage) (extension.Document, error) {
		return extension.Document{Says: "It.", Blocks: []extension.Block{extension.Tiles{}}}, nil
	}
	exit, stdout, stderr := run(t, world(t), []extension.Extension{astray}, "pages", "read", "machine/dev/example")
	if exit != 1 || !strings.Contains(stdout+stderr, "navigation.unsound") || strings.Contains(stdout, `"state"`) {
		t.Errorf("a row of tiles on a page laid out as a table: exit %d, stdout %q, stderr %q", exit, stdout, stderr)
	}
}

// invariant: what the core cannot hold is refused when the program is composed, never when a person runs a call:
// a grant not declared, a name taken, a call outside its extension's name.
func TestWhatTheCoreCannotHoldIsRefusedAtComposition(t *testing.T) {
	ungranted := example.Extension()
	ungranted.Grants = nil
	unphased := example.Extension()
	unphased.Keys = []extension.Key{unphased.Keys[0].In("dusk")}
	twice := example.Extension()
	twice.Name, twice.Calls, twice.Pages, twice.Kinds, twice.Commands = "second", nil, nil, nil, nil
	outsider := example.Extension()
	outsider.Name, outsider.Calls, outsider.Pages = "outsider", nil, nil
	drawn := func(json.RawMessage) (extension.Document, error) { return extension.Document{Says: "It."}, nil }
	paged := func(page extension.Page) []extension.Extension {
		shown := example.Extension()
		page.ID, page.Title, page.Answers = "example", "Example", "example.read"
		shown.Pages = []extension.Page{page}
		return []extension.Extension{shown}
	}
	stranger := example.Extension()
	stranger.Name, stranger.Commands = "stranger", nil
	echo := extension.Extension{Name: "echo", Summary: "It outlines a page another part gives.", Outline: &extension.Outline{Pages: []extension.Outlined{{ID: "example", Title: "Echo", Icon: extension.PlugIcon, Order: 8}}}}
	rival := extension.Extension{Name: "rival", Summary: "It outlines a page at the place of another.", Space: extension.MachineSpace, Outline: &extension.Outline{Pages: []extension.Outlined{{ID: "rival", Title: "Rival", Icon: extension.SunIcon, Order: 7}}}}
	astray := extension.Extension{Name: "astray", Summary: "It outlines a page no face draws.", Outline: &extension.Outline{Pages: []extension.Outlined{{ID: "astray", Title: "Astray", Icon: "rocket", Order: 1}}}}
	untitled := extension.Extension{Name: "untitled", Summary: "It outlines a page the tree cannot list.", Outline: &extension.Outline{Pages: []extension.Outlined{{ID: "untitled", Icon: extension.PlugIcon, Order: 1}}}}
	doubled := example.Extension()
	doubled.Pages = slices.Concat(doubled.Pages, doubled.Pages)
	for _, refused := range []struct {
		breaks     string
		extensions []extension.Extension
		says       string
	}{
		{"a key whose extension did not declare the grant its steps need", []extension.Extension{ungranted},
			"extension.refused: example: the key example needs the grant run-on-machine: its steps run on the machine"},
		{"a key planned in no part of a machine's life", []extension.Extension{unphased},
			`extension.refused: example: the key example is planned in "dusk", which is no part of a machine's life`},
		{"a key two extensions give", []extension.Extension{example.Extension(), twice},
			"extension.refused: second: the key example is already given by example"},
		{"a page two parts give, which `pages.read` would find by its id alone", []extension.Extension{example.Extension(), echo},
			"extension.refused: echo: the page example is already given by example"},
		{"a page one part gives twice", []extension.Extension{doubled},
			"extension.refused: example: the page example is already given by example"},
		{"a call named outside its extension", []extension.Extension{stranger},
			"extension.refused: stranger: the call example.read is not named stranger.<verb>"},
		{"a command named outside its extension", []extension.Extension{outsider},
			`extension.refused: outsider: the command "example.read" is no call named outsider.<verb>: an extension commands its own noun alone`},
		{"a page no call of its extension answers", []extension.Extension{{Name: "shadow", Summary: "It shows a place nothing answers.", Pages: []extension.Page{{ID: "shadow", Title: "Shadow", Pattern: extension.Listing, Answers: "", Blocks: drawn}}}},
			"extension.refused: shadow: the page shadow is answered by \"\", which is no call of the extension"},
		{"a page that is code and blocks together", paged(extension.Page{Pattern: extension.Listing, Blocks: drawn, Code: "example"}),
			"extension.refused: example: the page example is blocks and code together: its body has one author"},
		{"a page that is neither", paged(extension.Page{Pattern: extension.Listing}),
			"extension.refused: example: the page example is neither blocks nor code: nothing draws its body"},
		{"a coded page whose code names no file", paged(extension.Page{Pattern: extension.Listing, Code: "../other"}),
			"extension.refused: example: the page example is drawn by the code \"../other\", which is no name of a file of `display/`"},
		{"a page laid out in no pattern", paged(extension.Page{Pattern: "wall", Blocks: drawn}),
			"extension.refused: example: the page example is laid out in \"wall\", which is none of the six patterns"},
		{"a page that says an icon no face draws", paged(extension.Page{Pattern: extension.Listing, Blocks: drawn, Icon: "rocket", Order: 1}),
			"extension.refused: example: the page example says the icon \"rocket\", which is none of [arrows checklist database grid key layers link plug pulse server shapes sun]"},
		{"a page that says no icon", paged(extension.Page{Pattern: extension.Listing, Blocks: drawn, Order: 1}),
			"extension.refused: example: the page example says the icon \"\", which is none of [arrows checklist database grid key layers link plug pulse server shapes sun]"},
		{"a page that says no place in the tree", paged(extension.Page{Pattern: extension.Listing, Blocks: drawn, Icon: extension.PlugIcon}),
			"extension.refused: example: the page example says no place in the tree: its order counts from 1"},
		{"an outline whose page says an icon no face draws", []extension.Extension{astray},
			"extension.refused: astray: the page astray says the icon \"rocket\", which is none of [arrows checklist database grid key layers link plug pulse server shapes sun]"},
		{"an outline whose page says no title", []extension.Extension{untitled},
			"extension.refused: untitled: the page untitled says no title: the tree lists a page by its title"},
		{"two pages of one space at one place", []extension.Extension{example.Extension(), rival},
			"extension.refused: rival: the page rival is placed at 7, as the page example of example: two pages of one space never tie"},
		{"a history that keeps nothing", []extension.Extension{{Name: "hollow", Summary: "It remembers nothing.", Histories: []extension.History{{Name: "notes", Description: "The notes it took."}}}},
			"extension.refused: hollow: the history \"notes\" has no name, or keeps nothing"},
		{"a history that says nothing of what it keeps", []extension.Extension{{Name: "mute", Summary: "It remembers.", Histories: []extension.History{{Name: "notes", Keeps: 1}}}},
			"extension.refused: mute: the history notes has no description of one line"},
		{"a history described on two lines", []extension.Extension{{Name: "verbose", Summary: "It remembers.", Histories: []extension.History{{Name: "notes", Description: "The notes.\nAll of them.", Keeps: 1}}}},
			"extension.refused: verbose: the history notes has no description of one line"},
		{"a history whose book is a store the memory already keeps", []extension.Extension{{Name: "taken", Summary: "It remembers.", Histories: []extension.History{{Name: "notes", Description: "The notes it took.", Keeps: 1}}}},
			"extension.refused: the history notes of taken: the memory already keeps a store taken.notes"},
	} {
		if _, err := core.Over(fake.Configuration{}, &fake.Clock{}, core.World{Stores: []record.Store{taken}}, refused.extensions...); err == nil || err.Error() != refused.says {
			t.Errorf("%s: got %v, want %s", refused.breaks, err, refused.says)
		}
	}
}

// invariant: a handler reaches a machine only as far as its extension's grants: a command run without the grant is
// refused by the handle, and the machine never hears of it.
func TestAReachThatIsNotGrantedIsRefused(t *testing.T) {
	reaching := example.Extension()
	reaching.Grants, reaching.Keys = nil, nil
	exit, _, stderr := run(t, world(t), []extension.Extension{reaching}, "example", "read", "--on", "dev")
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
