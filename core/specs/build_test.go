package specs_test

import (
	"context"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/engine/system"
	systemcontract "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/image"
	images "spwn.sh/core/machine/image/contract"
	"spwn.sh/core/machine/machinefile"
	plugins "spwn.sh/core/machine/plugin"
	installs "spwn.sh/core/machine/plugin/contract"
	"spwn.sh/specs/systems"
)

// value: git as a plugin of the Library of the proofs: installed by apt, as root, on a system of the Debian family.
const gitPlugin = "kind: plugin\nsummary: 'Distributed version control system.'\napp:\n    methods:\n        - family: debian\n          needs: [sudo]\n          apt: [git]\n"

// value: the Ubuntu base of the proofs, named by its digest.
var ubuntuBase = "ghcr.io/cirruslabs/ubuntu@sha256:" + strings.Repeat("2", 64)

// value: the base of the proofs, an Ubuntu whose archive was read with its git at the newest: an install of it as
// root says nothing, as `sudo`'s attested case of a package held at the archive's newest does, so the bake is answered
// by the models alone.
func fresh() systems.System {
	ubuntu := systems.Ubuntu()
	ubuntu.Ground.Upgradable = nil
	return ubuntu
}

// value: the port of root in a guest of the proofs: refused on a guest Spwn did not make, by its record, and on one it
// made each admin step run behind `sudo -n` on the system of the proofs, as the runner of a real guest runs it; the
// port of `core/engine/system` itself is proved in its own brick.
type guestRoot struct {
	machine extension.Machine
	made    bool
}

func (g guestRoot) Authorize(context.Context, []systemcontract.Admin) (systemcontract.Authorized, error) {
	if !g.made {
		return nil, systemcontract.NotMade.Of(g.machine.Name())
	}
	return g, nil
}

func (g guestRoot) Run(ctx context.Context, command systemcontract.Command) (systemcontract.Ran, error) {
	ran, err := g.machine.Run(ctx, append([]string{"sudo", "-n", command.Program}, command.Args...)...)
	return systemcontract.Ran{Output: ran.Output, Exit: ran.Exit}, err
}

func (guestRoot) End(context.Context) error { return nil }

// value: a bench that builds images as the core composes it: the plugin brick over a Library holding git, the key
// `vm` handed that brick's key, the Machinefile's own apply on the build guest, an Ubuntu of the proofs, through the
// port of root of a guest Spwn made by its record, and a fake hypervisor whose registry holds the base.
type builds struct {
	shelf  *record.Process
	guest  *extensiontest.Machine
	made   map[string]bool
	router *call.Router
}

func building(t *testing.T, machinefiles map[string]string) builds {
	t.Helper()
	b := builds{shelf: record.InProcess(), made: map[string]bool{}, router: &call.Router{}}
	root := func(_ context.Context, machine extension.Machine) (systemcontract.RootPort, error) {
		return guestRoot{machine: machine, made: b.made[machine.Name()]}, nil
	}
	part := plugins.Compose(plugins.Given{
		Plugin: func(_ context.Context, name string) ([]byte, bool, error) {
			return []byte(gitPlugin), name == "git", nil
		},
		Plugins:   func(context.Context) ([]string, error) { return []string{"git"}, nil },
		Shelf:     b.shelf,
		Root:      root,
		Escalates: system.Escalates,
		Confine:   system.Confined,
	})
	keys := append(slices.Clone(part.Keys), image.KeyOf(part.Keys[0]))
	project := systemfake.NewFiles()
	for name, content := range machinefiles {
		project.Lay(name, []byte(content), 0o644)
	}
	b.guest = extensiontest.NewMachine("build-dev", machinefile.Compose(project, keys, root)).On(fresh())
	open := func(context.Context, string) (extension.Machine, error) { return b.guest, nil }
	technology := hypervisorfake.New()
	technology.Registry(ubuntuBase, guests.Linux)
	opened := hypervisorfake.Hypervisor{Technology: technology}
	b.router.List(image.Own(func(context.Context) (guests.Hypervisor, error) { return opened, nil }, b.shelf, time.Now, image.Builds{
		Mark: func(_ context.Context, guest, _ string) error {
			b.made[guest] = true
			return nil
		},
		Unmark: func(_ context.Context, guest string) error {
			delete(b.made, guest)
			return nil
		},
		Bake: machinefile.Baked(project, keys, root, open),
	}, machinefile.Resolved(project))...)
	return b
}

// invariant: an image built from a Machinefile that bakes git holds git: its image phase, carried out on the build
// guest, installs it through the path of `plugins install`, its admin step run through the port of root of a guest
// Spwn made, and the install is recorded for that guest, read again after its manager ran, as any install is.
func TestAnImageBuiltFromAMachinefileThatBakesGitHoldsGitRecorded(t *testing.T) {
	ctx := context.Background()
	b := building(t, map[string]string{"machines/dev.yaml": "vm:\n    image:\n        from: " + ubuntuBase + "\n        bake: [git]\n"})
	built, err := call.Ask(ctx, b.router, images.Build, images.BuildInput{Machinefiles: "machines/dev.yaml"})
	if err != nil || !slices.Equal(built.Built, []string{"dev"}) {
		t.Fatalf("Build = %+v, %v; want dev built", built, err)
	}
	if !slices.ContainsFunc(b.guest.Ran, func(ran string) bool { return strings.Contains(ran, "apt-get install -y -qq git") }) {
		t.Fatalf("the build guest ran %q; want git installed by apt", b.guest.Ran)
	}
	kept, found, err := record.Open(plugins.Store, installs.InstallDocument, b.shelf).Get(ctx, "git on build-dev")
	if err != nil || !found || !slices.Contains(kept.Names, "git") || !strings.HasPrefix(kept.Source, "sha256:") {
		t.Fatalf("the record of git on the build guest = %+v (found %v), %v; want git held, with the digest of its app", kept, found, err)
	}
}
