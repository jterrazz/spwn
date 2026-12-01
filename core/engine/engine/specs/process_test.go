package specs_test

import (
	"context"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
)

// value: a probe that answers the process its handle says the engine runs as on the machine it is asked of.
type process struct {
	Engine int  `json:"engine"`
	Guest  bool `json:"guest"`
}

var engined = extension.Declaration[struct{}, process]{Name: "watcher.engine", Summary: "Say the process of the engine on a machine.", Example: "watcher engine dev"}

func watcher() extension.Extension {
	return extension.Extension{
		Name:    "watcher",
		Summary: "A part of the proofs that says the process of the engine.",
		Space:   extension.MachineSpace,
		Calls: []extension.Call{extension.Bind(engined, func(_ context.Context, machine extension.Machine, _ struct{}) (process, error) {
			return process{Engine: machine.Engine(), Guest: machine.Guest()}, nil
		})},
		Commands: []extension.Command{{Call: engined.Name, On: extension.OnMachine, Refuses: []string{}}},
	}
}

// invariant: a part is handed the process of the engine on This Mac, the machine the engine runs on, and 0 on any
// other, which a program run there could never watch; every machine but This Mac is handed as a guest of it.
func TestThePartIsHandedTheEngineOnTheMacItRunsOn(t *testing.T) {
	spaces := engine.Spaces{Fleet: func(engine.Reach) (engine.Fleet, error) {
		return engine.Fleet{Find: func(_ context.Context, name string) error {
			if !slices.Contains([]string{extension.ThisMac, "dev"}, name) {
				return host.NoMachine.Of(name)
			}
			return nil
		}}, nil
	}}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir(), PID: 4242}, spaces, watcher())
	if err != nil {
		t.Fatal(err)
	}
	for machine, want := range map[string]string{extension.ThisMac: `{"engine":4242,"guest":false}`, "dev": `{"engine":0,"guest":true}`} {
		exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), []string{"watcher", "engine", "--on", machine})
		if exit != 0 || strings.TrimSpace(answered) != want {
			t.Errorf("%s: exit %d, answered %q, refused %q, want %s", machine, exit, answered, refused, want)
		}
	}
}
