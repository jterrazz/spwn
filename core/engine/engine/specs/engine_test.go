package specs_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/secret"
	"spwn.sh/extensions/example"
)

// invariant: the engine composes with no space: handed no brick of the Machine, the Agent or the OS space, it holds
// its own parts and the extensions, answers its own calls, and says of any machine that it is not there.
func TestTheEngineComposesWithNoSpace(t *testing.T) {
	composed, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, engine.Spaces{}, example.Extension())
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, part := range composed.Parts {
		names = append(names, part.Name)
	}
	if len(names) != 1 || names[0] != "example" {
		t.Errorf("with no space, the parts are %v: the extension alone", names)
	}
	for _, c := range []struct {
		does string
		args []string
		exit int
		says string
	}{
		{"it says what it holds", []string{"extensions", "list"}, 0, ""},
		{"it says how it runs", []string{"configuration", "show"}, 0, ""},
		{"no machine is there", []string{"engine", "beat", "dev"}, 2, "extension.no-machine: dev"},
		{"and none for a part either", []string{"example", "read", "dev"}, 2, "extension.no-machine: dev"},
		{"it says what this Mac gives it, with no door to it", []string{"permissions", "list"}, 0, ""},
		{"and opens nothing without a door", []string{"permissions", "ask", "Local Network"}, 1, "permissions.not-opened: Privacy & Security, Local Network: the engine was handed no door to this Mac"},
	} {
		exit, _, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), c.args)
		if int(exit) != c.exit || refused != c.says {
			t.Errorf("%s: exit %d, refused %q", c.does, exit, refused)
		}
	}
}

// value: the section a face of the proofs declares, which no brick reads.
type shown struct {
	Width int `json:"width" default:"80" help:"the columns a line is drawn in"`
}

// invariant: a section the face declares is resolved beside the engine's, from the file and its one variable, and
// `configuration show` lists it; a key it does not declare is refused like any other.
func TestTheSectionOfAFaceIsResolvedBesideTheEngine(t *testing.T) {
	face := configuration.Declare[shown]("face", "How the face of the proofs draws.")
	world := engine.World{Project: t.TempDir(), Faces: []configuration.Section{face}}
	source := fake.Configuration{Variables: map[string]string{"SPWN_FACE_WIDTH": "120"}}
	composed, err := engine.Over(source, &fake.Clock{}, world, engine.Spaces{})
	if err != nil {
		t.Fatal(err)
	}
	if last := composed.Sections[len(composed.Sections)-1]; last.Name != "face" || last.Variable("width") != "SPWN_FACE_WIDTH" {
		t.Errorf("the sections end with %q, want the face's", last.Name)
	}
	_, answered, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), []string{"configuration", "show"})
	if refused != "" || !strings.Contains(answered, `{"name":"face"`) || !strings.Contains(answered, `"value":"120"`) {
		t.Errorf("configuration show: %q, refused %q", answered, refused)
	}
	stray := fake.Configuration{Sections: map[string]map[string]string{"face": {"height": "9"}}}
	if _, err := engine.Over(stray, &fake.Clock{}, world, engine.Spaces{}); err == nil || err.Error() != "configuration.refused: the file sets `face.height`, a key its section does not declare" {
		t.Errorf("a key the face does not declare: %v", err)
	}
}

type grant struct {
	Part  string `json:"part"`
	Grant string `json:"grant"`
}

// value: the engine held open, which records whether it was asked to end.
type ending struct{ ended *bool }

func (e ending) End(bool)                            { *e.ended = true }
func (e ending) Try(engine.Trial)                    { *e.ended = true }
func (ending) Held() bool                            { return true }
func (ending) Answers() bool                         { return true }
func (ending) Foreign() string                       { return "" }
func (ending) Stale() string                         { return "" }
func (ending) First(string, []string) (string, bool) { return "", false }

// value: the machines, as a fleet that cannot list them gives them, counting each time it was asked.
func unlisted(asked *int) engine.Spaces {
	return engine.Spaces{Fleet: func(func(string) (string, bool), []engine.Page) engine.Fleet {
		return engine.Fleet{Names: func(context.Context) ([]string, error) {
			*asked++
			return nil, errors.New("tart: the machines could not be listed")
		}}
	}}
}

// invariant: a quit asked to stop the machines that cannot read which machines there are refuses with what the fleet
// said, and the engine is not asked to end, so no machine it would have stopped goes unsaid.
func TestAQuitThatCannotNameTheMachinesItStopsRefuses(t *testing.T) {
	ended, asked := false, 0
	composed, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir(), Process: ending{&ended}}, unlisted(&asked))
	if err != nil {
		t.Fatal(err)
	}
	exit, _, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), []string{"engine", "quit", "--stop-machines", "--yes"})
	if exit == 0 || !strings.Contains(refused, "the machines could not be listed") {
		t.Errorf("engine quit --stop-machines: exit %d, refused %q, want what the fleet said", exit, refused)
	}
	if ended {
		t.Error("the engine was asked to end on a quit that refused")
	}
}

// invariant: a plain quit lists no machine, so it closes even when the program that runs the machines does not
// answer: it stops none, names none, and the engine is asked to end.
func TestAPlainQuitListsNoMachine(t *testing.T) {
	ended, asked := false, 0
	composed, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir(), Process: ending{&ended}}, unlisted(&asked))
	if err != nil {
		t.Fatal(err)
	}
	exit, answered, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), []string{"engine", "quit", "--yes"})
	if exit != 0 || refused != "" || !strings.Contains(answered, `{"stopped":[]}`) {
		t.Errorf("engine quit: exit %d, answered %q, refused %q, want it closed with no machine stopped", exit, answered, refused)
	}
	if asked != 0 {
		t.Errorf("a plain quit asked the fleet for its machines %d times, want none", asked)
	}
	if !ended {
		t.Error("the engine was not asked to end on a plain quit")
	}
}

// invariant: what the program that runs the machines said when it did not answer reaches the doctor's finding
// screened, whether it said it in a plain error or in a failure whose subject was written whole.
func TestTheDoctorSaysNoSecretTheFleetSaid(t *testing.T) {
	token := "g" + "hp_" + strings.Repeat("A1b2C3d4E5", 4)
	for _, said := range []error{
		errors.New("tart: the registry refused " + token),
		&failure.Error{Mode: failure.Unexpected, Subject: "the registry refused " + token},
	} {
		spaces := engine.Spaces{Fleet: func(func(string) (string, bool), []engine.Page) engine.Fleet {
			return engine.Fleet{Names: func(context.Context) ([]string, error) { return nil, said }}
		}}
		ended := false
		composed, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir(), Process: ending{&ended}}, spaces)
		if err != nil {
			t.Fatal(err)
		}
		_, answered, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), []string{"engine", "doctor"})
		if refused != "" || !strings.Contains(answered, `"check":"hypervisor"`) {
			t.Fatalf("engine doctor: answered %q, refused %q, want the hypervisor's finding", answered, refused)
		}
		if strings.Contains(answered, token) || !strings.Contains(answered, secret.Marker) {
			t.Errorf("engine doctor carries what the fleet said unscreened: %s", answered)
		}
	}
}

func listed[Out any](name string) call.Handler {
	return call.Bind(call.Declaration[struct{}, Out]{Name: name, Summary: "List.", Example: strings.ReplaceAll(name, ".", " "), Far: true},
		func(context.Context, struct{}) (Out, error) {
			var out Out
			return out, nil
		})
}

// invariant: the identity of a device, what a part was granted, the permissions and the vault are guards: each
// is marked a guard, and one that differs between two engines refuses the whole link, never its channel alone.
func TestEveryChannelOfSecurityIsAGuard(t *testing.T) {
	calls := []call.Handler{listed[grant]("grants.list"), listed[grant]("device.list"), listed[grant]("permissions.list"), listed[grant]("vault.list"), listed[grant]("example.list")}
	here, err := engine.Channels(calls)
	if err != nil {
		t.Fatal(err)
	}
	var guards []string
	for _, d := range here {
		if d.Guard {
			guards = append(guards, d.Channel)
		}
	}
	if !slices.Equal(guards, []string{"device", "grants", "permissions", "vault"}) {
		t.Errorf("the guards are %v", guards)
	}
	for _, guard := range guards {
		changed := slices.Clone(calls)
		for i, handler := range changed {
			if handler.Meta().Brick() == guard {
				changed[i] = listed[struct {
					Part string `json:"part"`
				}](handler.Meta().Name)
			}
		}
		there, err := engine.Channels(changed)
		if err != nil {
			t.Fatal(err)
		}
		v := channel.Compare(channel.Greet(channel.Build{Version: "0.42.0"}, here), channel.Greet(channel.Build{Version: "0.43.0"}, there))
		if v.Open() || v.Refused != guard {
			t.Errorf("%s differs, and the link is refused by %q", guard, v.Refused)
		}
	}
}
