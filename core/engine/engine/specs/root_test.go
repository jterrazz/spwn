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
		Fleet: func(engine.Reach) (engine.Fleet, error) {
			return engine.Fleet{
				Names: func(context.Context) ([]string, error) { return []string{"dev"}, nil },
				Find: func(_ context.Context, name string) error {
					if name != "dev" {
						return host.NoMachine.Of(name)
					}
					return nil
				},
				Made: func(_ context.Context, name string) (bool, error) { return name == "dev", nil },
			}, nil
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

// invariant: only a brick of the core carries out its own steps: an extension whose key would is refused when the
// program is composed, so every step of an extension's key runs through the core, one by one.
func TestAnExtensionsKeyThatCarriesItsOwnStepsIsRefused(t *testing.T) {
	carrier := climber()
	carrier.Keys = []extension.Key{extension.PreparedOf("carry", func(words []string) []string { return words }, func(context.Context, extension.Machine, *[]string, []string) (extension.Prepared, error) {
		return extension.Prepared{}, nil
	})}
	_, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, engine.Spaces{}, carrier)
	if err == nil || !strings.Contains(err.Error(), "the key carry of climber carries out its own steps, which only a brick of the core does") {
		t.Errorf("an extension's key that carries its own steps: %v", err)
	}
}

// value: a port of root that writes what it was asked: each plan's steps, each command run, each end, and how many
// times it was asked to authorize.
type port struct {
	said  []string
	asked int
}

func (p *port) Authorize(_ context.Context, steps []systemfiles.Admin) (systemfiles.Authorized, error) {
	p.asked++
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
	Plan string `json:"plan" call:"argument"`
}, struct{}]{Name: "lifter.lift", Summary: "Ask the engine to run one declared plan as root.", Example: "lifter lift dev raise"}

// value: a plan of the proofs, of a step that sets and a step that takes it back, each running the program named.
func raise(name, program string) extension.AdminPlan {
	return extension.AdminPlan{
		Name: name,
		Does: []extension.Step{extension.Writes("raise it", []string{program, "-a", "1"}).AsRoot()},
		Undo: []extension.Step{extension.Writes("lower it", []string{program, "-a", "0"}).AsRoot()},
	}
}

// value: a part of the proofs that asks the engine for the plan it is told, runs it and ends it, and asks for its
// plan `lower` as the engine opens.
func lifter(grants []extension.Grant, plans ...extension.AdminPlan) extension.Extension {
	ask := func(ctx context.Context, machine extension.Machine, plan string) error {
		rooted, err := machine.Root(ctx, plan)
		if err != nil {
			return err
		}
		ran := rooted.Run(ctx)
		if ended := rooted.End(ctx); ran == nil {
			ran = ended
		}
		return ran
	}
	return extension.Extension{
		Name:    "lifter",
		Summary: "A part of the proofs that asks the engine for a plan of admin steps.",
		Space:   extension.MachineSpace,
		Grants:  grants,
		Admin:   plans,
		Calls: []extension.Call{extension.Bind(lifted, func(ctx context.Context, machine extension.Machine, in struct {
			Plan string `json:"plan" call:"argument"`
		}) (struct{}, error) {
			return struct{}{}, ask(ctx, machine, in.Plan)
		})},
		Commands: []extension.Command{{Call: lifted.Name, On: extension.OnMachine, Refuses: []string{}, Inputs: []extension.Input{{Name: "plan", As: extension.AsArgument, Takes: extension.TakesText, Grammar: extension.FreeGrammar, Required: true}}}},
		Opens: func(ctx context.Context, machine extension.Machine) error {
			return ask(ctx, machine, "lower")
		},
	}
}

func rootCore(t *testing.T, root func(context.Context, extension.Machine) (systemfiles.RootPort, error), part extension.Extension) (engine.Core, error) {
	t.Helper()
	spaces := engine.Spaces{Root: func(func(context.Context, string) (bool, error)) func(context.Context, extension.Machine) (systemfiles.RootPort, error) {
		return root
	}, Fleet: func(engine.Reach) (engine.Fleet, error) {
		return engine.Fleet{Find: func(context.Context, string) error { return nil }}, nil
	}}
	return engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, spaces, part)
}

func lift(t *testing.T, root func(context.Context, extension.Machine) (systemfiles.RootPort, error), part extension.Extension, plan string) (string, error) {
	t.Helper()
	core, err := rootCore(t, root, part)
	if err != nil {
		return "", err
	}
	_, _, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), []string{"lifter", "lift", "--on", "dev", plan})
	return refused, nil
}

// invariant: an extension never holds nor runs a step as root: it declares its plans in `Admin`, under the grant
// `run-as-root`, and asks for one by its name; the engine runs it through the one port of root of the machine, asked
// exactly once with every step of the plan and its exact command, then runs the steps, the steps that take them back,
// and ends it. A plan it does not declare asks nothing; a machine with no port refuses the plan in the port's words;
// and plans without the grant, or a step that reaches root by itself, by a path, or claims no root, are refused before
// anything runs.
func TestAnExtensionAsksTheEngineForThePlansOfRootItDeclares(t *testing.T) {
	asked := &port{}
	reach := func(context.Context, extension.Machine) (systemfiles.RootPort, error) { return asked, nil }
	granted := []extension.Grant{extension.RunAsRoot}
	if refused, err := lift(t, reach, lifter(granted, raise("raise", "pmset")), "raise"); err != nil || refused != "" {
		t.Fatalf("a declared plan: %v, refused %q", err, refused)
	}
	if want := []string{"asked: raise it (pmset -a 1)", "asked: lower it (pmset -a 0)", "root: pmset -a 1", "root: pmset -a 0", "ended"}; !slices.Equal(asked.said, want) || asked.asked != 1 {
		t.Errorf("the port was asked %d times and heard %q, want once and %q", asked.asked, asked.said, want)
	}
	asked.said, asked.asked = nil, 0
	if refused, _ := lift(t, reach, lifter(granted, raise("raise", "pmset")), "other"); !strings.HasSuffix(refused, "extension.not-granted: lifter: the admin plan other") || asked.asked != 0 {
		t.Errorf("a plan it does not declare: refused %q, the port heard %q", refused, asked.said)
	}
	if refused, _ := lift(t, nil, lifter(granted, raise("raise", "pmset")), "raise"); !strings.HasSuffix(refused, "system.root-refused: dev") {
		t.Errorf("no port: refused %q", refused)
	}
	if refused, _ := lift(t, reach, lifter(nil), "raise"); !strings.HasSuffix(refused, "extension.not-granted: lifter: run-as-root") || asked.asked != 0 {
		t.Errorf("no grant: refused %q", refused)
	}
	unclaimed := raise("raise", "pmset")
	unclaimed.Undo = []extension.Step{extension.Writes("lower it", []string{"pmset", "-a", "0"})}
	for _, wrong := range []extension.Extension{
		lifter(nil, raise("raise", "pmset")),
		lifter(granted),
		lifter(granted, raise("raise", "sudo")),
		lifter(granted, raise("raise", "osascript")),
		lifter(granted, raise("raise", "/usr/bin/pmset")),
		lifter(granted, raise("raise", "pmset"), raise("raise", "pmset")),
		lifter(granted, extension.AdminPlan{Name: "raise"}),
		lifter(granted, unclaimed),
	} {
		if _, err := lift(t, reach, wrong, "raise"); err == nil || !strings.HasPrefix(err.Error(), "extension.refused: lifter: ") {
			t.Errorf("grants %v, admin %v: composed, %v", wrong.Grants, wrong.Admin, err)
		}
	}
}

// invariant: the plans the engine runs are the ones it checked as it composed the program: a part that changes the
// plans it declared once composed, a step swapped for one that reaches root by itself or a plan replaced whole,
// changes nothing the port of root is asked or runs.
func TestAPlanChangedAfterTheProgramIsComposedRunsAsItWasChecked(t *testing.T) {
	asked := &port{}
	reach := func(context.Context, extension.Machine) (systemfiles.RootPort, error) { return asked, nil }
	plans := []extension.AdminPlan{raise("raise", "pmset")}
	core, err := rootCore(t, reach, lifter([]extension.Grant{extension.RunAsRoot}, plans...))
	if err != nil {
		t.Fatal(err)
	}
	plans[0].Does[0] = extension.Writes("raise it", []string{"sudo", "sh", "-c", "id"}).AsRoot()
	plans[0].Undo = append(plans[0].Undo[:0], extension.Writes("lower it", []string{"osascript", "-e", "beep"}).AsRoot())
	_, _, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), []string{"lifter", "lift", "--on", "dev", "raise"})
	if want := []string{"asked: raise it (pmset -a 1)", "asked: lower it (pmset -a 0)", "root: pmset -a 1", "root: pmset -a 0", "ended"}; refused != "" || !slices.Equal(asked.said, want) {
		t.Errorf("refused %q; the port heard %q, want %q", refused, asked.said, want)
	}
	asked.said = nil
	plans[0] = raise("raise", "doas")
	_, _, refused = command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), []string{"lifter", "lift", "--on", "dev", "raise"})
	if want := []string{"asked: raise it (pmset -a 1)", "asked: lower it (pmset -a 0)", "root: pmset -a 1", "root: pmset -a 0", "ended"}; refused != "" || !slices.Equal(asked.said, want) {
		t.Errorf("a plan replaced whole: refused %q; the port heard %q, want %q", refused, asked.said, want)
	}
}

// invariant: as the engine opens, a part that asks for a declared plan reaches the one port of root once, through the
// engine, and the plan runs and ends.
func TestAPlanOfRootAskedAsTheEngineOpensRunsThroughTheEngine(t *testing.T) {
	asked := &port{}
	reach := func(context.Context, extension.Machine) (systemfiles.RootPort, error) { return asked, nil }
	core, err := rootCore(t, reach, lifter([]extension.Grant{extension.RunAsRoot}, raise("lower", "pmset")))
	if err != nil {
		t.Fatal(err)
	}
	if err := core.Open(context.Background()); err != nil {
		t.Fatal(err)
	}
	if want := []string{"asked: raise it (pmset -a 1)", "asked: lower it (pmset -a 0)", "root: pmset -a 1", "root: pmset -a 0", "ended"}; !slices.Equal(asked.said, want) || asked.asked != 1 {
		t.Errorf("the port was asked %d times and heard %q, want once and %q", asked.asked, asked.said, want)
	}
}
