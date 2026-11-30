package specs_test

import (
	"context"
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
	Holds  bool     `json:"holds"`
	Labels []string `json:"labels"`
}

var readHeld = extension.Declaration[struct{}, heldRead]{Name: "holding.read", Summary: "Read what the released Spwn holds on a machine.", Example: "holding read dev"}

func holding() extension.Extension {
	return extension.Extension{
		Name:    "holding",
		Summary: "A part of the proofs that reads what the released Spwn holds on a machine.",
		Space:   extension.MachineSpace,
		Calls: []extension.Call{extension.Bind(readHeld, func(_ context.Context, machine extension.Machine, _ struct{}) (heldRead, error) {
			held := machine.Released()
			return heldRead{Holds: held.Holds(), Labels: append([]string{}, held.Labels...)}, nil
		})},
		Commands: []extension.Command{{Call: readHeld.Name, On: extension.OnMachine, Refuses: []string{}}},
	}
}

// invariant: the engine hands every part, on This Mac alone, the labels of the jobs the spaces say the released Spwn
// owns there; a guest is held by nothing of it, and a part needs no grant to read it.
func TestWhatTheReleasedSpwnHoldsIsHandedOnThisMacAlone(t *testing.T) {
	spaces := engine.Spaces{
		Released: []string{"com.example.released.", "com.example.setting"},
		Fleet: func(engine.Reach) engine.Fleet {
			return engine.Fleet{
				Names: func(context.Context) ([]string, error) { return []string{extension.ThisMac, "dev"}, nil },
				Find: func(_ context.Context, name string) error {
					if name != extension.ThisMac && name != "dev" {
						return host.NoMachine.Of(name)
					}
					return nil
				},
			}
		},
	}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, spaces, holding())
	if err != nil {
		t.Fatal(err)
	}
	run := func(args ...string) (int, string, string) {
		exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), args)
		return int(exit), strings.TrimSpace(answered), refused
	}
	if exit, answered, refused := run("holding", "read", "--on", extension.ThisMac); exit != 0 || answered != `{"holds":true,"labels":["com.example.released.","com.example.setting"]}` {
		t.Errorf("This Mac: exit %d, answered %q, refused %q", exit, answered, refused)
	}
	if exit, answered, refused := run("holding", "read", "--on", "dev"); exit != 0 || answered != `{"holds":false,"labels":[]}` {
		t.Errorf("dev: exit %d, answered %q, refused %q", exit, answered, refused)
	}
}
