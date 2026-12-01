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

// value: what a part reads of what the released Spwn holds on a machine.
type heldRead struct {
	Labels  []string `json:"labels"`
	Tailnet bool     `json:"tailnet"`
}

var readHeld = extension.Declaration[struct{}, heldRead]{Name: "holding.read", Summary: "Read what the released Spwn holds on a machine.", Example: "holding read dev"}

func holding() extension.Extension {
	return extension.Extension{
		Name:    "holding",
		Summary: "A part of the proofs that reads what the released Spwn holds on a machine.",
		Space:   extension.MachineSpace,
		Calls: []extension.Call{extension.Bind(readHeld, func(_ context.Context, machine extension.Machine, _ struct{}) (heldRead, error) {
			held := machine.Released()
			return heldRead{Labels: append([]string{}, held.Labels...), Tailnet: held.Tailnet}, nil
		})},
		Commands: []extension.Command{{Call: readHeld.Name, On: extension.OnMachine, Refuses: []string{}}},
	}
}

// invariant: the engine hands every part, on each machine the fleet says the released Spwn holds, This Mac and a
// machine it runs alike, the labels of the jobs the spaces say it owns, and its table of Tailscale; a machine the
// engine made is held by nothing of it, and a part needs no grant to read it.
func TestWhatTheReleasedSpwnHoldsIsHandedOnEachMachineItHolds(t *testing.T) {
	machines := []string{extension.ThisMac, "dev", "made"}
	spaces := engine.Spaces{
		Released: []string{"com.example.released.", "com.example.setting"},
		Fleet: func(engine.Reach) (engine.Fleet, error) {
			return engine.Fleet{
				Names: func(context.Context) ([]string, error) { return machines, nil },
				Find: func(_ context.Context, name string) error {
					if !slices.Contains(machines, name) {
						return host.NoMachine.Of(name)
					}
					return nil
				},
				Released: func(name string) bool { return name != "made" },
			}, nil
		},
	}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, spaces, holding())
	if err != nil {
		t.Fatal(err)
	}
	held := `{"labels":["com.example.released.","com.example.setting"],"tailnet":true}`
	for _, step := range []struct{ machine, want string }{
		{extension.ThisMac, held},
		{"dev", held},
		{"made", `{"labels":[],"tailnet":false}`},
	} {
		exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), []string{"holding", "read", "--on", step.machine})
		if exit != 0 || strings.TrimSpace(answered) != step.want {
			t.Errorf("%s: exit %d, answered %q, refused %q, want %s", step.machine, exit, answered, refused, step.want)
		}
	}
}
