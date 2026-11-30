package specs_test

import (
	"context"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
	"spwn.sh/extensions/example"
)

// value: a probe that answers, for the machine it is asked of, whether it is on there, as its handle says.
type turned struct {
	On bool `json:"on"`
}

var asked = extension.Declaration[struct{}, turned]{Name: "probe.turned", Summary: "Say whether the probe is on for a machine.", Example: "probe turned dev"}

func probe() extension.Extension {
	return extension.Extension{
		Name:    "probe",
		Summary: "A part of the proofs that says whether it is on.",
		Space:   extension.MachineSpace,
		Calls: []extension.Call{extension.Bind(asked, func(ctx context.Context, machine extension.Machine, _ struct{}) (turned, error) {
			on, err := machine.TurnedOn(ctx)
			return turned{On: on}, err
		})},
		Commands: []extension.Command{{Call: asked.Name, On: extension.OnMachine, Refuses: []string{}}},
	}
}

// value: a probe off on every machine until its owner turns it on there, which turns its own switch once the name of
// the machine is typed again, and answers the file that decides in its place.
type owned struct {
	File string `json:"file"`
}

var (
	chosenTurned = extension.Declaration[struct{}, turned]{Name: "chosen.turned", Summary: "Say whether the chosen probe is on for a machine.", Example: "chosen turned --on dev"}
	chosenEnable = extension.Declaration[struct{}, owned]{Name: "chosen.enable", Summary: "Turn the chosen probe on for a machine.", Example: "chosen enable --on dev", Confirm: func(struct{}) extension.Action {
		return extension.Action{Consequence: "the machine, which the probe now reaches"}
	}}
)

func chosen() extension.Extension {
	return extension.Extension{
		Name:    "chosen",
		Summary: "A part of the proofs that is off until it is turned on.",
		Space:   extension.MachineSpace,
		Opt:     true,
		Calls: []extension.Call{
			extension.Bind(chosenTurned, func(ctx context.Context, machine extension.Machine, _ struct{}) (turned, error) {
				on, err := machine.TurnedOn(ctx)
				return turned{On: on}, err
			}),
			extension.Bind(chosenEnable, func(ctx context.Context, machine extension.Machine, _ struct{}) (owned, error) {
				file, err := machine.Turn(ctx, true)
				return owned{File: file}, err
			}),
		},
		Commands: []extension.Command{
			{Call: chosenTurned.Name, On: extension.OnMachine, Refuses: []string{}},
			{Call: chosenEnable.Name, On: extension.OnMachine, Plans: true, Names: true, Refuses: []string{}, Question: extension.Question{Title: "Turn the probe on?", Detail: "The probe reaches the machine.", Loses: "Nothing."}},
		},
	}
}

// value: one machine, `dev`, and what the file it follows declares: nothing when `follows` is empty.
type ground struct {
	follows  string
	declared string
}

func composed(t *testing.T, on *ground) (run func(args ...string) (int, string, string), key func() extension.Key) {
	t.Helper()
	var keys []extension.Key
	spaces := engine.Spaces{
		Parts: func(given engine.Given) []extension.Extension {
			keys = given.Keys
			return nil
		},
		Fleet: func(engine.Reach) (engine.Fleet, error) {
			return engine.Fleet{
				Names: func(context.Context) ([]string, error) { return []string{"dev"}, nil },
				Find: func(_ context.Context, name string) error {
					if name != "dev" {
						return host.NoMachine.Of(name)
					}
					return nil
				},
			}, nil
		},
		Declared: func(engine.Given) engine.Declared {
			return func(_ context.Context, _ string, key string) (string, json.RawMessage, bool, error) {
				if on.follows == "" || key != "extensions" {
					return "", nil, on.follows != "", nil
				}
				return on.follows, json.RawMessage(on.declared), true, nil
			}
		},
	}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, spaces, example.Extension(), probe(), chosen())
	if err != nil {
		t.Fatal(err)
	}
	folder := t.TempDir()
	t.Chdir(folder)
	held, err := os.Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = held.Close() })
	closed, err := core.Remember(context.Background(), int(held.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = closed() })
	run = func(args ...string) (int, string, string) {
		exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), args)
		return int(exit), strings.TrimSpace(answered), refused
	}
	key = func() extension.Key {
		for _, given := range keys {
			if given.Name == "extensions" {
				return given
			}
		}
		t.Fatal("the engine gives no key `extensions` to the file")
		return extension.Key{}
	}
	return run, key
}

func listedOn(t *testing.T, run func(args ...string) (int, string, string), page string) bool {
	t.Helper()
	exit, answered, refused := run("navigation", "read")
	if exit != 0 {
		t.Fatalf("navigation read: exit %d, refused %q", exit, refused)
	}
	return strings.Contains(answered, `"page":"`+page+`"`)
}

// invariant: off turns an extension away from one machine's navigation and writes one row of the memory; on brings it
// back; the handle of the extension says each, and nothing it holds is reached.
func TestAnExtensionIsTurnedOffAndOnForOneMachine(t *testing.T) {
	run, _ := composed(t, &ground{})
	if !listedOn(t, run, "machine/dev/example") {
		t.Fatal("before any switch, the page of example is not listed on dev")
	}
	if _, answered, _ := run("probe", "turned", "--on", "dev"); answered != `{"on":true}` {
		t.Errorf("before any switch, the handle says %s", answered)
	}
	for _, c := range []struct {
		args   []string
		answer string
		listed bool
		dump   string
	}{
		{[]string{"extensions", "off", "example", "--machine", "dev"}, `{"extension":"example","machine":"dev","on":false}`, false, `"key":"dev/example"`},
		{[]string{"extensions", "on", "example", "--machine", "dev"}, `{"extension":"example","machine":"dev","on":true}`, true, `"key":"dev/example"`},
	} {
		exit, answered, refused := run(c.args...)
		if exit != 0 || answered != c.answer {
			t.Errorf("%v: exit %d, answered %s, refused %q", c.args, exit, answered, refused)
		}
		if listed := listedOn(t, run, "machine/dev/example"); listed != c.listed {
			t.Errorf("%v: the page of example is listed on dev: %v", c.args, listed)
		}
		if _, dumped, _ := run("memory", "dump"); !strings.Contains(dumped, `"store":"extensions.switches"`) || !strings.Contains(dumped, c.dump) {
			t.Errorf("%v: the memory holds %s", c.args, dumped)
		}
	}
	run("extensions", "off", "probe", "--machine", "dev")
	if _, answered, _ := run("probe", "turned", "--on", "dev"); answered != `{"on":false}` {
		t.Errorf("turned off, the handle says %s", answered)
	}
}

// invariant: a switch refuses what it cannot turn, before it writes anything.
func TestASwitchRefusesWhatItCannotTurn(t *testing.T) {
	run, _ := composed(t, &ground{})
	for _, c := range []struct {
		args    []string
		refused string
	}{
		{[]string{"extensions", "off", "absent", "--machine", "dev"}, "engine.no-extension: absent"},
		{[]string{"extensions", "off", "example"}, "engine.no-machine-named"},
		{[]string{"extensions", "on", "example", "--machine", "lab"}, "extension.no-machine: lab"},
		{[]string{"extensions", "off", "permissions", "--machine", "dev"}, "engine.no-extension: permissions"},
	} {
		if exit, _, refused := run(c.args...); exit != 2 || refused != c.refused {
			t.Errorf("%v: exit %d, refused %q", c.args, exit, refused)
		}
	}
	if _, dumped, _ := run("memory", "dump"); strings.Contains(dumped, "extensions.switches") {
		t.Errorf("a refused switch wrote %s", dumped)
	}
}

// invariant: a machine that follows a file is switched by what the file declares under `extensions`: a switch of an
// extension the file names is refused with the line to write, writing nothing, and any other is written.
func TestTheFileAMachineFollowsSaysWhatIsOn(t *testing.T) {
	run, _ := composed(t, &ground{follows: "Machinefile", declared: `{"example":"off"}`})
	if listedOn(t, run, "machine/dev/example") {
		t.Error("the file turns example off, and its page is listed on dev")
	}
	if _, answered, _ := run("probe", "turned", "--on", "dev"); answered != `{"on":true}` {
		t.Errorf("the file does not name the probe, and its handle says %s", answered)
	}
	if exit, _, refused := run("extensions", "on", "example", "--machine", "dev"); exit != 2 || refused != "engine.declared: Machinefile: example: on" {
		t.Errorf("a switch of a machine that follows a file: exit %d, refused %q", exit, refused)
	}
	if _, dumped, _ := run("memory", "dump"); strings.Contains(dumped, "extensions.switches") {
		t.Errorf("a refused switch wrote %s", dumped)
	}
	if exit, answered, refused := run("extensions", "off", "probe", "--machine", "dev"); exit != 0 || answered != `{"extension":"probe","machine":"dev","on":false}` {
		t.Errorf("a switch of what the file does not name: exit %d, answered %s, refused %q", exit, answered, refused)
	}
	if _, answered, _ := run("probe", "turned", "--on", "dev"); answered != `{"on":false}` {
		t.Errorf("the file does not name the probe, its owner turned it off, and its handle says %s", answered)
	}
	if _, dumped, _ := run("memory", "dump"); !strings.Contains(dumped, `"key":"dev/probe"`) {
		t.Errorf("a switch of what the file does not name wrote no row: %s", dumped)
	}
}

// invariant: what is on for a machine is read in one order: the line the file it follows writes for the extension,
// then the switch its owner turned in the memory, then on, the default.
func TestTheFileThenTheMemoryThenTheDefaultSayWhatIsOn(t *testing.T) {
	on := &ground{}
	run, _ := composed(t, on)
	run("extensions", "off", "probe", "--machine", "dev")
	for _, c := range []struct {
		declared string
		answer   string
		says     string
	}{
		{`{"example":"off"}`, `{"on":false}`, "the file does not name the probe, and the memory turned it off"},
		{`{"probe":"on"}`, `{"on":true}`, "the file turns the probe on over the memory"},
		{`{"probe":"off"}`, `{"on":false}`, "the file turns the probe off"},
	} {
		on.follows, on.declared = "Machinefile", c.declared
		if _, answered, _ := run("probe", "turned", "--on", "dev"); answered != c.answer {
			t.Errorf("%s: the handle says %s", c.says, answered)
		}
	}
	on.follows = ""
	run("extensions", "on", "probe", "--machine", "dev")
	on.follows, on.declared = "Machinefile", `{}`
	if _, answered, _ := run("probe", "turned", "--on", "dev"); answered != `{"on":true}` {
		t.Errorf("neither the file nor the memory turns the probe off, and its handle says %s", answered)
	}
	if !listedOn(t, run, "machine/dev/example") {
		t.Error("nothing ever turned example, and its page is not listed on dev")
	}
}

// invariant: the key `extensions` of a file is planned with no step, and refused whole when it names what this build
// does not hold or says neither `on` nor `off`.
func TestTheKeyOfAFileIsPlannedWithNoStep(t *testing.T) {
	_, key := composed(t, &ground{})
	for _, c := range []struct {
		wanted  string
		refused string
	}{
		{`{"example":"off","probe":"on"}`, ""},
		{`{"absent":"on"}`, "engine.bad-switches: absent: no extension of this build"},
		{`{"example":"maybe"}`, "engine.bad-switches: example: maybe"},
		{`["example"]`, "engine.bad-switches: extensions"},
	} {
		steps, err := key().Plan(context.Background(), nil, json.RawMessage(c.wanted))
		said := ""
		if err != nil {
			said = err.Error()
		}
		if len(steps) != 0 || !strings.HasPrefix(said, c.refused) || (c.refused == "") != (err == nil) {
			t.Errorf("%s: %d steps, refused %q", c.wanted, len(steps), said)
		}
	}
	run, _ := composed(t, &ground{follows: "Machinefile", declared: `{"example":"maybe"}`})
	if exit, _, refused := run("extensions", "off", "example", "--machine", "dev"); exit != 2 || refused != "engine.bad-switches: example: maybe" {
		t.Errorf("a file that holds what is no switch: exit %d, refused %q", exit, refused)
	}
}

// invariant: an extension marked `Opt` is off for a machine until its owner turns it on there, and the file and the
// memory are read before that default as for any other.
func TestAnExtensionMarkedOptIsOffUntilItIsTurnedOn(t *testing.T) {
	on := &ground{}
	run, _ := composed(t, on)
	if _, answered, _ := run("chosen", "turned", "--on", "dev"); answered != `{"on":false}` {
		t.Errorf("before any switch, the handle of an extension marked Opt says %s", answered)
	}
	if exit, _, refused := run("extensions", "on", "chosen", "--machine", "dev"); exit != 0 {
		t.Fatalf("extensions on chosen: exit %d, refused %q", exit, refused)
	}
	if _, answered, _ := run("chosen", "turned", "--on", "dev"); answered != `{"on":true}` {
		t.Errorf("turned on by its owner, the handle says %s", answered)
	}
	on.follows, on.declared = "Machinefile", `{"chosen":"off"}`
	if _, answered, _ := run("chosen", "turned", "--on", "dev"); answered != `{"on":false}` {
		t.Errorf("the file turns it off over the memory, and the handle says %s", answered)
	}
}

// invariant: an extension turns its own switch for the machine it is handed, once the name of that machine is typed
// again; a file the machine follows that names it is answered by its name, and nothing is written.
func TestAnExtensionTurnsItsOwnSwitchOnceTheMachineIsNamed(t *testing.T) {
	on := &ground{}
	run, _ := composed(t, on)
	for _, c := range []struct {
		args    []string
		refused string
	}{
		{[]string{"chosen", "enable", "--on", "dev"}, "confirmation.name-needed: the machine, which the probe now reaches"},
		{[]string{"chosen", "enable", "--on", "dev", "--yes"}, "command.bad-usage"},
		{[]string{"chosen", "enable", "--on", "dev", "--confirm", "lab"}, "confirmation.mismatch: lab"},
	} {
		if exit, _, refused := run(c.args...); exit == 0 || !strings.HasPrefix(refused, c.refused) {
			t.Errorf("%v: exit %d, refused %q", c.args, exit, refused)
		}
	}
	if _, dumped, _ := run("memory", "dump"); strings.Contains(dumped, "extensions.switches") {
		t.Errorf("an enable not confirmed wrote %s", dumped)
	}
	if exit, answered, refused := run("chosen", "enable", "--on", "dev", "--confirm", "dev"); exit != 0 || answered != `{"file":""}` {
		t.Errorf("an enable confirmed by the machine's name: exit %d, answered %s, refused %q", exit, answered, refused)
	}
	if _, answered, _ := run("chosen", "turned", "--on", "dev"); answered != `{"on":true}` {
		t.Errorf("the extension turned itself on, and its handle says %s", answered)
	}
	if _, dumped, _ := run("memory", "dump"); !strings.Contains(dumped, `"key":"dev/chosen"`) {
		t.Errorf("the extension's own switch wrote no row: %s", dumped)
	}
	run("extensions", "off", "chosen", "--machine", "dev")
	on.follows, on.declared = "Machinefile", `{"chosen":"off"}`
	if exit, answered, refused := run("chosen", "enable", "--on", "dev", "--confirm", "dev"); exit != 0 || answered != `{"file":"Machinefile"}` {
		t.Errorf("an enable of a machine whose file names the extension: exit %d, answered %s, refused %q", exit, answered, refused)
	}
	on.follows = ""
	if _, answered, _ := run("chosen", "turned", "--on", "dev"); answered != `{"on":false}` {
		t.Errorf("an enable the file decided wrote the switch: the handle says %s", answered)
	}
}
