package specs_test

import (
	"context"
	"encoding/json"
	"os"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/specs/extensiontest"
	systemfiles "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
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

// value: a port of root that writes what it was asked: each plan's steps, each command run, each end.
type port struct {
	said []string
}

func (p *port) Authorize(_ context.Context, steps []systemfiles.Admin) (systemfiles.Authorized, error) {
	for _, step := range steps {
		p.said = append(p.said, "asked: "+step.Does+" ("+strings.Join(append([]string{step.Command.Program}, step.Command.Args...), " ")+")")
	}
	return p, nil
}

func (p *port) Run(_ context.Context, command systemfiles.Command) (systemfiles.Ran, error) {
	p.said = append(p.said, "root: "+strings.Join(append([]string{command.Program}, command.Args...), " "))
	return systemfiles.Ran{}, nil
}

func (p *port) End(context.Context) error {
	p.said = append(p.said, "ended")
	return nil
}

var lifted = extension.Declaration[struct {
	Program string `json:"program" call:"argument"`
}, struct{}]{Name: "lifter.lift", Summary: "Run one program as root.", Example: "lifter lift dev pmset"}

// value: a part of the proofs that runs as root the program it is told, when it may.
func lifter(grants []extension.Grant, admin []string) extension.Extension {
	return extension.Extension{
		Name:    "lifter",
		Summary: "A part of the proofs that runs a program as root.",
		Space:   extension.MachineSpace,
		Grants:  grants,
		Admin:   admin,
		Calls: []extension.Call{extension.Bind(lifted, func(ctx context.Context, machine extension.Machine, in struct {
			Program string `json:"program" call:"argument"`
		}) (struct{}, error) {
			step := extension.Step{Does: "lift " + in.Program, Run: []string{in.Program, "-a"}, Root: true}
			rooted, err := machine.Root(ctx, []extension.Step{step})
			if err != nil {
				return struct{}{}, err
			}
			defer func() { _ = rooted.End(ctx) }()
			_, err = rooted.Run(ctx, step)
			return struct{}{}, err
		})},
		Commands: []extension.Command{{Call: lifted.Name, On: extension.OnMachine, Refuses: []string{}, Inputs: []extension.Input{{Name: "program", As: extension.AsArgument, Takes: extension.TakesText, Grammar: extension.FreeGrammar, Required: true}}}},
	}
}

func lift(t *testing.T, root func(context.Context, extension.Machine) (systemfiles.RootPort, error), part extension.Extension, program string) (string, error) {
	t.Helper()
	spaces := engine.Spaces{Root: func(func(context.Context, string) (bool, error)) func(context.Context, extension.Machine) (systemfiles.RootPort, error) {
		return root
	}, Fleet: func(engine.Reach) engine.Fleet {
		return engine.Fleet{Find: func(context.Context, string) error { return nil }}
	}}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, spaces, part)
	if err != nil {
		return "", err
	}
	_, _, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), []string{"lifter", "lift", "dev", program})
	return refused, nil
}

// invariant: an extension runs as root only a program it names in `Admin`, under the grant `run-as-root`, through
// the one port of root of the machine: the port is asked once with the step and its exact command, runs it, and is
// ended. A program it does not name asks nothing; a machine with no port refuses the plan in the port's words; and
// what it names without the grant, or a program that reaches root by itself, is refused before the program runs.
func TestAnExtensionRunsAsRootOnlyTheProgramsItNames(t *testing.T) {
	asked := &port{}
	reach := func(context.Context, extension.Machine) (systemfiles.RootPort, error) { return asked, nil }
	granted := []extension.Grant{extension.RunAsRoot}
	if refused, err := lift(t, reach, lifter(granted, []string{"pmset"}), "pmset"); err != nil || refused != "" {
		t.Fatalf("a named program: %v, refused %q", err, refused)
	}
	if want := []string{"asked: lift pmset (pmset -a)", "root: pmset -a", "ended"}; !slices.Equal(asked.said, want) {
		t.Errorf("the port heard %q, want %q", asked.said, want)
	}
	asked.said = nil
	if refused, _ := lift(t, reach, lifter(granted, []string{"pmset"}), "rm"); !strings.HasSuffix(refused, "extension.not-granted: lifter: the admin step lift rm") || len(asked.said) != 0 {
		t.Errorf("a program it does not name: refused %q, the port heard %q", refused, asked.said)
	}
	if refused, _ := lift(t, nil, lifter(granted, []string{"pmset"}), "pmset"); !strings.HasSuffix(refused, "system.root-refused: dev") {
		t.Errorf("no port: refused %q", refused)
	}
	if refused, _ := lift(t, reach, lifter(nil, nil), "pmset"); !strings.HasSuffix(refused, "extension.not-granted: lifter: run-as-root") || len(asked.said) != 0 {
		t.Errorf("no grant: refused %q", refused)
	}
	for _, wrong := range []extension.Extension{lifter(nil, []string{"pmset"}), lifter(granted, nil), lifter(granted, []string{"sudo"}), lifter(granted, []string{"/usr/bin/pmset"})} {
		if _, err := lift(t, reach, wrong, "pmset"); err == nil || !strings.HasPrefix(err.Error(), "extension.refused: lifter: ") {
			t.Errorf("grants %v, admin %v: composed, %v", wrong.Grants, wrong.Admin, err)
		}
	}
}
