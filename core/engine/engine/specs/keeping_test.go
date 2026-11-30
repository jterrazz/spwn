package specs_test

import (
	"context"
	"encoding/json"
	"os"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
	"spwn.sh/extensions/example"
)

// value: what the machines of a proof did: each beat a job was told, by machine, and each start asked of the fleet;
// the ticks the proof hands the clock, and whether the clock stopped them.
type tended struct {
	mu      sync.Mutex
	beaten  chan string
	started []string
	ticks   chan time.Time
	stopped bool
}

func newTended() *tended {
	return &tended{beaten: make(chan string, 16), ticks: make(chan time.Time, 1)}
}

func (k *tended) beat(name string) {
	k.beaten <- name
}

func (k *tended) clock() (<-chan time.Time, func()) {
	return k.ticks, func() {
		k.mu.Lock()
		defer k.mu.Unlock()
		k.stopped = true
	}
}

type named struct {
	Machines []string `json:"machines"`
}

type wanted struct {
	File    string          `json:"file"`
	Wanted  json.RawMessage `json:"wanted"`
	Started bool            `json:"started"`
}

var (
	keeperList   = extension.Declaration[struct{}, named]{Name: "keeper.list", Summary: "Name the machine the keeper is asked of.", Example: "keeper list --on dev", Far: true}
	keeperWanted = extension.Declaration[struct{}, wanted]{Name: "keeper.wanted", Summary: "Say what the file the machine follows wants of the keeper.", Example: "keeper wanted --on dev"}
	keeperStart  = extension.Declaration[struct{}, wanted]{Name: "keeper.start", Summary: "Start the machine.", Example: "keeper start --on dev"}
)

// value: a part of the proofs that keeps machines: its job notes each beat, it starts a machine when granted, reads
// its own key of the file, and lists the machine it is asked of, for every machine at once.
func keeper(k *tended, grants ...extension.Grant) extension.Extension {
	return extension.Extension{
		Name:    "keeper",
		Summary: "A part of the proofs that keeps machines.",
		Space:   extension.MachineSpace,
		Grants:  append([]extension.Grant{extension.RunOnMachine}, grants...),
		Calls: []extension.Call{
			extension.Bind(keeperList, func(_ context.Context, machine extension.Machine, _ struct{}) (named, error) {
				return named{Machines: []string{machine.Name()}}, nil
			}),
			extension.Bind(keeperWanted, func(ctx context.Context, machine extension.Machine, _ struct{}) (wanted, error) {
				file, document, err := machine.Wanted(ctx, "tended")
				return wanted{File: file, Wanted: document}, err
			}),
			extension.Bind(keeperStart, func(ctx context.Context, machine extension.Machine, _ struct{}) (wanted, error) {
				started, err := machine.Start(ctx)
				return wanted{Started: started}, err
			}),
		},
		Commands: []extension.Command{
			{Call: keeperList.Name, On: extension.OnMachine, Far: true, Fans: true, Refuses: []string{}},
			{Call: keeperWanted.Name, On: extension.OnMachine, Refuses: []string{}},
			{Call: keeperStart.Name, On: extension.OnMachine, Refuses: []string{}},
		},
		Keys: []extension.Key{extension.KeyOf("tended", func(context.Context, extension.Machine, json.RawMessage) ([]extension.Step, error) { return nil, nil })},
		Jobs: []extension.Job{{Name: "note", Run: func(_ context.Context, machine extension.Machine, _ time.Time) error {
			k.beat(machine.Name())
			return nil
		}}},
	}
}

// value: an engine over three machines, `dev` and `web` that answer and `gone`, named and not found; `web` runs,
// `dev` does not; `dev` follows a file that writes the key `tended`; its clock ticks when the proof hands it a tick.
func keeping(t *testing.T, k *tended, grants ...extension.Grant) (engine.Core, func(args ...string) (int, string, string)) {
	t.Helper()
	spaces := engine.Spaces{
		Fleet: func(engine.Reach) engine.Fleet {
			return engine.Fleet{
				Names: func(context.Context) ([]string, error) { return []string{"dev", "gone", "web"}, nil },
				Find: func(_ context.Context, name string) error {
					if name == "gone" {
						return host.Unreachable.Of(name)
					}
					return nil
				},
				Start: func(_ context.Context, name string) (bool, error) {
					k.mu.Lock()
					defer k.mu.Unlock()
					k.started = append(k.started, name)
					return name == "dev", nil
				},
			}
		},
		Declared: func(engine.Given) engine.Declared {
			return func(_ context.Context, machine, key string) (string, json.RawMessage, bool, error) {
				if machine != "dev" || key != "tended" {
					return "", nil, machine == "dev", nil
				}
				return "Machinefile", json.RawMessage(`{"check":"web:80"}`), true, nil
			}
		},
	}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir(), Ticks: k.clock}, spaces, example.Extension(), keeper(k, grants...))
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
	return core, func(args ...string) (int, string, string) {
		exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), args)
		return int(exit), strings.TrimSpace(answered), refused
	}
}

// invariant: nothing beats before the engine opens nor after it ends; while it is open, the clock beats every machine
// the fleet lists, again and again, and a machine it cannot reach stops no other.
func TestTheClockBeatsEveryMachineOnlyWhileTheEngineIsOpen(t *testing.T) {
	k := newTended()
	core, _ := keeping(t, k)
	if len(k.beaten) != 0 {
		t.Fatalf("the clock beat %d machines before the engine opened", len(k.beaten))
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	if err := core.Open(ctx); err != nil {
		t.Fatal(err)
	}
	var beaten []string
	for range 2 {
		k.ticks <- time.Time{}
		beaten = append(beaten, <-k.beaten, <-k.beaten)
	}
	core.End(context.Background())
	if !slices.Equal(beaten, []string{"dev", "web", "dev", "web"}) {
		t.Errorf("two ticks beat %q: want dev and web at each, gone never", beaten)
	}
	k.ticks <- time.Time{}
	if len(k.beaten) != 0 || !k.stopped {
		t.Errorf("after the engine ended, the clock beat %d machines, its ticks stopped %v", len(k.beaten), k.stopped)
	}
}

// invariant: a part starts a machine through its handle only with the grant `start-machine`: one that runs is left as
// it is, one that does not is started; without the grant the fleet is asked nothing.
func TestAPartStartsAMachineOnlyWithItsGrant(t *testing.T) {
	k := newTended()
	_, run := keeping(t, k)
	if exit, _, refused := run("keeper", "start", "--on", "dev"); exit == 0 || !strings.Contains(refused, "extension.not-granted: keeper: start-machine") {
		t.Errorf("a start with no grant: exit %d, refused %q", exit, refused)
	}
	if len(k.started) != 0 {
		t.Fatalf("a part with no grant started %q", k.started)
	}
	k = newTended()
	_, run = keeping(t, k, extension.StartMachine)
	if _, answered, _ := run("keeper", "start", "--on", "dev"); !strings.Contains(answered, `"started":true`) {
		t.Errorf("a machine that did not run: %s", answered)
	}
	if _, answered, _ := run("keeper", "start", "--on", "web"); !strings.Contains(answered, `"started":false`) {
		t.Errorf("a machine that runs: %s", answered)
	}
	if !slices.Equal(k.started, []string{"dev", "web"}) {
		t.Errorf("the fleet was asked to start %q", k.started)
	}
}

// invariant: a part reads its own key of the file the machine follows, with the file's name, and none where the file
// says nothing.
func TestAPartReadsItsKeyOfTheFileTheMachineFollows(t *testing.T) {
	_, run := keeping(t, newTended())
	if _, answered, _ := run("keeper", "wanted", "--on", "dev"); answered != `{"file":"Machinefile","wanted":{"check":"web:80"},"started":false}` {
		t.Errorf("a machine whose file writes the key: %s", answered)
	}
	if _, answered, _ := run("keeper", "wanted", "--on", "web"); answered != `{"file":"","wanted":null,"started":false}` {
		t.Errorf("a machine that follows no file: %s", answered)
	}
}

// invariant: a call that fans out answers the lists of every machine joined, in the order they are named, a machine
// that cannot be reached left out; a machine and every machine together are refused, and asked nothing.
func TestACallThatFansOutAnswersForEveryMachine(t *testing.T) {
	_, run := keeping(t, newTended())
	if exit, answered, refused := run("keeper", "list", "--all-machines"); exit != 0 || answered != `{"machines":["dev","web"]}` {
		t.Errorf("every machine: exit %d, answered %s, refused %q", exit, answered, refused)
	}
	if exit, _, refused := run("keeper", "list", "--all-machines", "--on", "dev"); exit != 2 || refused != "extension.one-machine-or-all: dev" {
		t.Errorf("one machine and all: exit %d, refused %q", exit, refused)
	}
	if exit, _, _ := run("keeper", "wanted", "--all-machines"); exit == 0 {
		t.Error("a call that does not fan out took --all-machines")
	}
}

// invariant: a call marked to fan out whose document is not one list is refused as the program is composed.
func TestACallThatFansOutAnswersOneList(t *testing.T) {
	part := keeper(newTended())
	part.Commands[1].Fans, part.Commands[1].Far = true, true
	if err := host.Validate(part); err == nil || !strings.Contains(err.Error(), "keeper.wanted answers for every machine and its document is not one list") {
		t.Errorf("composed: %v", err)
	}
}
