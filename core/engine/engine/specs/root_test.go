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
	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/effect"
)

// value: a part of the proofs whose key plans the step its document names: one that claims root, one that reaches
// root by itself, or one that runs as the user.
func climber() extension.Extension {
	steps := map[string]extension.Step{
		"claim": {Does: "install git as root", Run: []string{"apt-get", "install", "git"}, Root: true},
		"sudo":  {Does: "reboot", Run: []string{"/usr/bin/sudo", "reboot"}},
		"ask":   {Does: "ask for the rights", Run: []string{"osascript", "-e", "beep"}},
		"plain": {Does: "say hello", Run: []string{"echo", "hello"}},
	}
	return extension.Extension{
		Name:    "climber",
		Summary: "A part of the proofs that plans a step of each kind.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Keys: []extension.Key{extension.KeyOf("climb", func(_ context.Context, _ extension.Machine, wanted string) ([]extension.Step, error) {
			return []extension.Step{steps[wanted]}, nil
		})},
	}
}

func handed(t *testing.T, effects ...effect.Effect) (engine.Given, error) {
	t.Helper()
	var given engine.Given
	spaces := engine.Spaces{
		Parts: func(g engine.Given) []extension.Extension {
			given = g
			return nil
		},
		Fleet: func(engine.Reach) engine.Fleet {
			return engine.Fleet{
				Names: func(context.Context) ([]string, error) { return []string{"dev"}, nil },
				Find: func(_ context.Context, name string) error {
					if name != "dev" {
						return host.NoMachine.Of(name)
					}
					return nil
				},
				Made: func(_ context.Context, name string) (bool, error) { return name == "dev", nil },
			}
		},
	}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir(), Effects: effects}, spaces, climber())
	if err != nil {
		return engine.Given{}, err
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
	return given, nil
}

// invariant: a step is an admin step only where the manifest of its plugin says `needs: sudo`: a step an extension
// plans that claims root is refused, and so is one that reaches root by itself, by its name or its path; a step that
// runs as the user is planned as it is.
func TestAStepThatClaimsRootWithoutAManifestThatNeedsItIsRefused(t *testing.T) {
	given, err := handed(t)
	if err != nil {
		t.Fatal(err)
	}
	var climb extension.Key
	for _, key := range given.Keys {
		if key.Name == "climb" {
			climb = key
		}
	}
	if climb.Plan == nil {
		t.Fatal("the engine gives no key `climb`")
	}
	dev := extensiontest.NewMachine("dev", climber())
	for wanted, refused := range map[string]string{
		"claim": "system.not-admin: install git as root",
		"sudo":  "system.escalates: reboot",
		"ask":   "system.escalates: ask for the rights",
		"plain": "",
	} {
		steps, err := climb.Plan(context.Background(), dev, json.RawMessage(`"`+wanted+`"`))
		said := ""
		if err != nil {
			said = err.Error()
		}
		if said != refused || (refused == "") != (len(steps) == 1) {
			t.Errorf("%s: %d steps, refused %q, want %q", wanted, len(steps), said, refused)
		}
	}
}

// invariant: whether Spwn made a machine, which the port of root reads before it runs anything as root in a guest,
// is the fleet's word, handed to the parts as the fleet said it.
func TestThePartsReadWhetherSpwnMadeAMachineFromTheFleet(t *testing.T) {
	given, err := handed(t)
	if err != nil {
		t.Fatal(err)
	}
	for name, want := range map[string]bool{"dev": true, "byhand": false} {
		if made, err := given.Made(context.Background(), name); made != want || err != nil {
			t.Errorf("Made(%s) = %v, %v; want %v", name, made, err, want)
		}
	}
}

// invariant: an effect, whose plugin's manifest the engine is not handed, never claims root nor reaches it by
// itself: its taking back is refused when the program is composed, and a value it sets when it is planned.
func TestAnEffectThatClaimsRootIsRefused(t *testing.T) {
	plain := effect.Step{Does: "say hello", Run: []string{"echo", "hello"}}
	climbing := effect.Effect{Name: "climbing", Summary: "Climbs.", Undo: []effect.Step{plain}, Set: func(value string) ([]effect.Step, error) {
		if value == "up" {
			return []effect.Step{{Does: "run as root", Run: []string{"/usr/bin/doas", "reboot"}}}, nil
		}
		return []effect.Step{plain}, nil
	}}
	given, err := handed(t, climbing)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := given.Effects[0].Set("up"); err == nil || err.Error() != "system.escalates: run as root" {
		t.Errorf("a value that reaches root: %v", err)
	}
	if steps, err := given.Effects[0].Set("down"); err != nil || len(steps) != 1 {
		t.Errorf("a value as the user: %v, %v", steps, err)
	}
	claimed := climbing
	claimed.Undo = []effect.Step{{Does: "take it back as root", Run: []string{"rm", "/etc/climbing"}, Root: true}}
	if _, err := handed(t, claimed); err == nil || !strings.Contains(err.Error(), "system.not-admin: take it back as root") {
		t.Errorf("an undo that claims root: %v", err)
	}
}
