package specs_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/engine/system"
	systemcontract "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/image"
	images "spwn.sh/core/machine/image/contract"
	"spwn.sh/core/machine/machine"
	machines "spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machinefile"
	plugins "spwn.sh/core/machine/plugin"
	installs "spwn.sh/core/machine/plugin/contract"
	"spwn.sh/specs/systems"
)

// value: git as a plugin of the Library of the proofs: installed by apt, as root, on a system of the Debian family.
const gitPlugin = "kind: plugin\nsummary: 'Distributed version control system.'\napp:\n    methods:\n        - family: debian\n          needs: [sudo]\n          apt: [git]\n"

// value: the bases of the proofs, an Ubuntu and a macOS, each named by its digest.
var (
	ubuntuBase = "ghcr.io/cirruslabs/ubuntu@sha256:" + strings.Repeat("2", 64)
	macBase    = "ghcr.io/cirruslabs/macos-tahoe-xcode@sha256:" + strings.Repeat("3", 64)
)

// value: the build guest's system of the proofs, an Ubuntu whose archive was read with its git at the newest: an
// install of it as root says nothing, as `sudo`'s attested case of a package held at the archive's newest does, so
// the bake is answered by the models alone.
func fresh() systems.System {
	ubuntu := systems.Ubuntu()
	ubuntu.Ground.Upgradable = nil
	return ubuntu
}

// value: the port of root the image phase runs through in a guest of the proofs: refused on a guest Spwn did not make,
// by its record, and on one it made each admin step run behind `sudo -n` on the system of the proofs, as the runner
// of a real guest runs it; the port of `core/engine/system` itself is proved in its own brick.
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

// value: a bench that builds images and makes machines as the core composes them: the plugin brick over a Library
// holding git, the key `vm` handed that brick's key, the Machinefile's own apply on the build guest, an Ubuntu of the
// proofs; the machine brick, whose record says Spwn made the build guest and whose port of root, `core/engine/system`'s
// own, locks the login its base gave; and a fake hypervisor whose registry holds both bases, which says each line run
// in a guest, as root behind `sudo -n --`, and answers it 0. A Machinefile named by a path ending `.yaml` is a file of
// the project; one named otherwise is a file of the Library, read as the program reads it.
type builds struct {
	shelf      *record.Process
	guest      *extensiontest.Machine
	technology *hypervisorfake.Technology
	router     *call.Router
	mu         sync.Mutex
	inside     []string
}

func (b *builds) said() []string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return slices.Clone(b.inside)
}

func building(t *testing.T, machinefiles map[string]string) *builds {
	t.Helper()
	b := &builds{shelf: record.InProcess(), router: &call.Router{}, technology: hypervisorfake.New()}
	b.technology.Registry(ubuntuBase, guests.Linux).Registry(macBase, guests.MacOS).Leases("mac", guests.Behind, "192.168.64.5")
	b.technology.Inside = func(name string, command []string) (guests.Ran, error) {
		b.mu.Lock()
		defer b.mu.Unlock()
		b.inside = append(b.inside, name+": "+strings.Join(command, " "))
		if strings.Join(command, " ") == "/bin/cat /etc/ssh/ssh_host_ed25519_key.pub" {
			return guests.Ran{Output: hypervisorfake.HostKey + " root@guest\n"}, nil
		}
		return guests.Ran{}, nil
	}
	opened := hypervisorfake.Hypervisor{Technology: b.technology}
	open := func(context.Context) (guests.Hypervisor, error) { return opened, nil }
	clock := func() time.Time { return time.Date(2026, 11, 30, 9, 0, 0, 0, time.UTC) }
	fleet := machine.Own(open, b.shelf, clock, nil, system.Guest, nil, image.Locks(b.shelf), nil, nil, nil, nil)
	root := func(ctx context.Context, machine extension.Machine) (systemcontract.RootPort, error) {
		made, err := fleet.Made(ctx, machine.Name())
		return guestRoot{machine: machine, made: made}, err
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
		if strings.HasSuffix(name, ".yaml") {
			project.Lay(name, []byte(content), 0o644)
		}
	}
	b.guest = extensiontest.NewMachine("build-dev", machinefile.Compose(project, keys, root)).On(fresh())
	handle := func(context.Context, string) (extension.Machine, error) { return b.guest, nil }
	b.router.List(fleet.Calls...)
	library := func(_ context.Context, name string) ([]byte, bool, error) {
		raw, held := machinefiles[name]
		return []byte(raw), held && strings.HasPrefix(raw, "kind: machinefile\n"), nil
	}
	b.router.List(image.Own(open, b.shelf, clock, image.Builds{Mark: fleet.Mark, Unmark: fleet.Unmark, Bake: machinefile.Baked(project, library, keys, root, handle), Seal: fleet.Seal, Held: func(context.Context, string) (string, error) { return "", nil }}, machinefile.Resolved(project, library))...)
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

// invariant: a build takes a Library name where it takes a path, as the words say: the Machinefile of a shared source,
// `@studio/dev`, and one of the owner's own Library, a bare name, are read from the Library, named after the file, and
// read from it again by a bare build, which finds them current.
func TestAnImageIsBuiltFromAMachinefileOfTheLibraryByItsName(t *testing.T) {
	ctx := context.Background()
	b := building(t, map[string]string{
		"@studio/dev": "kind: machinefile\nsummary: 'A Linux machine of the studio.'\nvm:\n    image:\n        from: " + ubuntuBase + "\n        bake: [git]\n",
		"web":         "kind: machinefile\nsummary: 'Mine.'\nvm:\n    image:\n        from: " + ubuntuBase + "\n",
	})
	built, err := call.Ask(ctx, b.router, images.Build, images.BuildInput{Machinefiles: "@studio/dev web"})
	if err != nil || !slices.Equal(built.Built, []string{"dev", "web"}) {
		t.Fatalf("Build of two Library names = %+v, %v; want dev and web built", built, err)
	}
	if _, found, _ := record.Open(plugins.Store, installs.InstallDocument, b.shelf).Get(ctx, "git on build-dev"); !found {
		t.Error("what @studio/dev bakes was not installed through the plugins key")
	}
	again, err := call.Ask(ctx, b.router, images.Build, images.BuildInput{})
	if err != nil || len(again.Built) != 0 || !slices.Equal(again.Current, []string{"dev", "web"}) {
		t.Fatalf("a bare build = %+v, %v; want both current, read from the Library again", again, err)
	}
	if _, err := call.Ask(ctx, b.router, images.Build, images.BuildInput{Machinefiles: "@studio/none"}); err == nil || !strings.HasPrefix(err.Error(), "image.no-recipe") {
		t.Errorf("a Library name its source does not hold = %v; want image.no-recipe", err)
	}
}

// invariant: a machine made from an image built here has no login by the password its base gave: from a Linux base,
// the build locked the password of `admin` as root, through the port of root of a guest Spwn made, before the image
// was made from the guest, and the machine starts behind the Mac; from a macOS base, the machine is held to the
// lockdown a machine of a fetched macOS image is, run at its start before it reaches the network, which keeps it off
// the network while no key of this Mac can take the password's place.
func TestAMachineMadeFromABuiltImageHasNoDefaultPasswordLogin(t *testing.T) {
	ctx := context.Background()
	b := building(t, map[string]string{
		"machines/dev.yaml":   "vm:\n    image:\n        from: " + ubuntuBase + "\n",
		"machines/xcode.yaml": "vm:\n    image:\n        from: " + macBase + "\n",
	})
	if _, err := call.Ask(ctx, b.router, images.Build, images.BuildInput{Machinefiles: "machines/dev.yaml machines/xcode.yaml"}); err != nil {
		t.Fatalf("Build: %v", err)
	}
	locked := slices.Index(b.said(), "build-dev: sudo -n -- /usr/bin/passwd -l admin")
	made := slices.Index(b.technology.Asked(), "create dev build-dev")
	if locked < 0 || made < 0 || slices.ContainsFunc(b.said(), func(line string) bool { return strings.HasPrefix(line, "build-xcode: ") }) {
		t.Fatalf("the guests ran %q, the hypervisor was asked %q; want the Linux base's password locked as root before dev was made, and nothing run in the macOS one", b.said(), b.technology.Asked())
	}
	for name, from := range map[string]string{"web": "dev", "mac": "xcode"} {
		if _, err := call.Ask(ctx, b.router, machines.Create, machines.CreateInput{Name: name, Image: from}); err != nil {
			t.Fatalf("create %s from %s: %v", name, from, err)
		}
	}
	if _, err := call.Ask(ctx, b.router, machines.Start, machines.NameInput{Name: "web"}); err != nil {
		t.Fatalf("start web: %v", err)
	}
	before := len(b.said())
	_, err := call.Ask(ctx, b.router, machines.Start, machines.NameInput{Name: "mac"})
	var refused *failure.Error
	if !errors.As(err, &refused) || refused.Mode.Code != machines.Unlocked.Code {
		t.Fatalf("start mac = %v; want %s, its lockdown run and no key of this Mac to put in", err, machines.Unlocked.Code)
	}
	if ran := b.said()[before:]; len(ran) == 0 || !strings.HasPrefix(ran[0], "mac: sudo -n -- /bin/cat /etc/ssh/ssh_host_ed25519_key.pub") {
		t.Errorf("the start of mac ran %q; want its lockdown first", ran)
	}
	if slices.ContainsFunc(b.technology.Asked(), func(said string) bool { return strings.HasPrefix(said, "onto ") }) {
		t.Errorf("the hypervisor was asked %q; want no machine onto the network", b.technology.Asked())
	}
}
