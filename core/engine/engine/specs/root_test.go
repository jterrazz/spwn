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
	"spwn.sh/core/plugin"
)

// value: a part of the proofs whose key plans the step its document names: one that claims root, one that reaches
// root by itself, or one that runs as the user.
func climber() extension.Extension {
	steps := map[string]extension.Step{
		"claim": extension.Writes("install git as root", []string{"apt-get", "install", "git"}).AsRoot(),
		"sudo":  extension.Writes("reboot", []string{"/usr/bin/sudo", "reboot"}),
		"ask":   extension.Writes("ask for the rights", []string{"osascript", "-e", "beep"}),
		"plain": extension.Writes("say hello", []string{"echo", "hello"}),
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

func handed(t *testing.T, effects ...plugin.Effect) (engine.Given, error) {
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
	plain := plugin.Writes("say hello", []string{"echo", "hello"})
	climbing := plugin.Effect{Name: "climbing", Summary: "Climbs.", Undo: []plugin.Step{plain}, Set: func(value string) ([]plugin.Step, error) {
		switch value {
		case "up":
			return []plugin.Step{plugin.Writes("run as root", []string{"/usr/bin/doas", "reboot"})}, nil
		case "blind":
			return []plugin.Step{extension.WritesUnknown("run a script", []string{"bash", "-c", "true"}, "a script")}, nil
		}
		return []plugin.Step{plain}, nil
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
	if _, err := given.Effects[0].Set("blind"); err == nil || !strings.Contains(err.Error(), "the effect climbing, step 1: it cannot say what it writes (a script)") {
		t.Errorf("a value whose step cannot say its writes: %v", err)
	}
	claimed := climbing
	claimed.Undo = []plugin.Step{plugin.Writes("take it back as root", []string{"rm", "/etc/climbing"}, "/etc/climbing").AsRoot()}
	if _, err := handed(t, claimed); err == nil || !strings.Contains(err.Error(), "system.not-admin: take it back as root") {
		t.Errorf("an undo that claims root: %v", err)
	}
}
