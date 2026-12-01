package specs_test

import (
	"context"
	"path"
	"slices"
	"strings"
	"sync"
	"testing"
	"testing/synctest"
	"time"

	system "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/machine/hypervisor"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/application/gateway"
	"spwn.sh/core/machine/hypervisor/internal/domain"
	"spwn.sh/core/machine/hypervisor/internal/infrastructure/tart"
	"spwn.sh/core/machine/hypervisor/specs/contracttest"
	"spwn.sh/specs/systems"
	tartmodel "spwn.sh/specs/systems/programs/tart"
)

// value: the engine's own folder of data in a home no proof reaches, the folder of its machines inside it, and its own
// `tart`.
const (
	data   = "/proof/someone/.local/share/spwn-next"
	guests = data + "/vms"
	binary = data + "/tart/tart.app/Contents/MacOS/tart"
)

// value: where `tart` writes the configuration of the guest of that name, from the engine's folder of data: under the
// folder of machines it is told, at the place the model of `specs/systems` lays it under its own.
func configured(name string) string {
	return path.Join(path.Base(guests), strings.TrimPrefix(tartmodel.Laid(name), tartmodel.Home+"/"))
}

// value: a door whose `tart` is the model of `specs/systems`, on a Mac of its fakes: a run is answered by the model
// only when it is told the engine's own folder of guests and nothing else of its environment, and any other run, or
// one the model does not answer, is a finding the proof fails on.
type modelled struct {
	mu       sync.Mutex
	machine  *systems.Machine
	findings []string
}

func (m *modelled) answer(command system.Command) system.Ran {
	m.mu.Lock()
	defer m.mu.Unlock()
	if want := []string{"PATH=/usr/bin:/bin:/usr/sbin:/sbin", "TART_HOME=" + guests}; command.Program != binary || !slices.Equal(command.Env, want) {
		m.findings = append(m.findings, "tart "+strings.Join(command.Args, " ")+": env "+strings.Join(command.Env, " "))
		return system.Ran{Exit: 127}
	}
	said, err := m.machine.Run(append([]string{"tart"}, command.Args...), "")
	if err != nil {
		m.findings = append(m.findings, err.Error())
		return system.Ran{Exit: 127, Errors: err.Error()}
	}
	return system.Ran{Output: said.Stdout, Errors: said.Stderr, Exit: said.Exit}
}

func onTheModel(t *testing.T, laid ...contract.Guest) gateway.Technology {
	ground := map[string]string{}
	for _, guest := range laid {
		ground[tartmodel.Laid(guest.Name)] = "{}\n"
	}
	m := &modelled{machine: systems.MacOS().Boot(ground)}
	for _, guest := range laid {
		if guest.Running {
			if err := m.machine.Serve("tart", "held", map[string]string{"MACHINE": guest.Name}); err != nil {
				t.Fatal(err)
			}
		}
	}
	t.Cleanup(func() {
		m.mu.Lock()
		defer m.mu.Unlock()
		for _, finding := range m.findings {
			t.Error(finding)
		}
	})
	technology, err := tart.New(&systemfake.Runner{Programs: map[string]systemfake.Program{binary: {Answers: m.answer}}}, data, binary)
	if err != nil {
		t.Fatal(err)
	}
	technology.Poll = time.Millisecond
	return technology
}

// invariant: the adapter is proved against the model of `tart`, never against a guest: booting one is the real half,
// a case of `specs/acceptance`.
func TestTartKeepsTheContractOfTheTechnologyOnTheModel(t *testing.T) {
	contracttest.Technology(t, onTheModel)
}

// invariant: every run of `tart` the engine makes, whatever its verb, is told TART_HOME, the folder of the engine's
// own machines inside its own folder of data, and is handed nothing else of the engine's environment: never the HOME
// that would lead `tart` to the folder it takes when it is not told, which the released Spwn's guests are in.
func TestEveryRunOfTartIsToldTheEnginesOwnFolderOfGuests(t *testing.T) {
	runner := &systemfake.Runner{Programs: map[string]systemfake.Program{
		binary:        {Says: "[]"},
		"/sbin/route": {Says: "   route to: default\n  interface: en0\n"},
	}}
	technology, err := tart.New(runner, data, binary)
	if err != nil {
		t.Fatal(err)
	}
	technology.Poll = time.Millisecond
	ctx := context.Background()
	proof, _ := domain.Proved("dev", 1, contract.Marker{Read: true})
	_, _ = technology.Guests(ctx)
	_ = technology.Boot(ctx, "dev", nil)
	_ = technology.Bridge(ctx, "dev", "en0", proof, nil)
	_, _ = technology.Fetch(ctx, "image", "ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd")
	_, _ = technology.Address(ctx, "dev", contract.Behind, time.Second)
	_, _ = technology.Address(ctx, "dev", contract.Bridged, time.Second)
	_ = technology.Stop(ctx, "dev")
	_ = technology.Delete(ctx, "dev")
	_ = technology.Rename(ctx, "dev", "lab")
	_ = technology.Resize(ctx, "dev", contract.Size{CPUs: 4, Disk: 256})
	_ = technology.Resize(ctx, "dev", contract.Size{})
	_, _ = technology.Exec(ctx, "dev", []string{"true"})
	_, _ = technology.Interface(ctx)
	runs := map[string]bool{}
	for _, command := range runner.Asked() {
		runs[command.Program+" "+strings.Join(command.Args, " ")] = true
		if !strings.HasPrefix(command.Program, "/") {
			t.Errorf("%s %v is run by its name; want an absolute path", command.Program, command.Args)
		}
		told := slices.DeleteFunc(slices.Clone(command.Env), func(variable string) bool { return !strings.HasPrefix(variable, "TART_HOME=") })
		if !slices.Equal(told, []string{"TART_HOME=" + guests}) {
			t.Errorf("%s %v is told %v; want TART_HOME=%s once", command.Program, command.Args, told, guests)
		}
		if len(command.Env) != 2 || slices.ContainsFunc(command.Env, func(variable string) bool { return strings.HasPrefix(variable, "HOME=") }) {
			t.Errorf("%s %v is handed %v; want PATH and TART_HOME alone", command.Program, command.Args, command.Env)
		}
	}
	for _, run := range []string{
		binary + " list --format json",
		binary + " run --no-graphics dev",
		binary + " run --no-graphics --net-bridged en0 dev",
		binary + " ip dev --wait 1",
		binary + " ip dev --wait 1 --resolver arp",
		binary + " stop --timeout 30 dev",
		binary + " delete dev",
		binary + " rename dev lab",
		binary + " set dev --cpu 4 --disk-size 256",
		binary + " exec dev true",
		binary + " clone ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd image",
		binary + " set image --random-mac",
		"/sbin/route -n get default",
	} {
		if !runs[run] {
			t.Errorf("`%s` was never run: the proof covers every run the adapter makes", run)
		}
	}
}

func told(t *testing.T, answers func(system.Command) system.Ran) *tart.Tart {
	t.Helper()
	technology, err := tart.New(&systemfake.Runner{Programs: map[string]systemfake.Program{binary: {Answers: answers}}}, data, binary)
	if err != nil {
		t.Fatal(err)
	}
	technology.Poll = time.Millisecond
	return technology
}

func TestAnImageTartCachedFromARegistryIsNoGuest(t *testing.T) {
	technology := told(t, func(system.Command) system.Ran {
		return system.Ran{Output: `[{"Name":"ghcr.io/cirruslabs/macos-tahoe-base:latest","Source":"OCI","Running":false},{"Name":"dev","Source":"local","Running":true,"Disk":256}]`}
	})
	guests, err := technology.Guests(context.Background())
	if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "dev", Running: true, Disk: 256}}) {
		t.Fatalf("Guests = %v, %v; want dev alone, its disk of 256 GB", guests, err)
	}
}

// invariant: a resize that changes nothing runs nothing.
func TestAResizeThatChangesNothingRunsNoTart(t *testing.T) {
	ran := 0
	technology := told(t, func(system.Command) system.Ran { ran++; return system.Ran{} })
	if err := technology.Resize(context.Background(), "dev", contract.Size{}); err != nil || ran != 0 {
		t.Errorf("Resize of nothing = %v, %d runs; want none", err, ran)
	}
}

func TestARunOfTartThatFailsCarriesWhatItSaid(t *testing.T) {
	said := "Error: the disk of dev is locked by another process"
	technology := told(t, func(system.Command) system.Ran { return system.Ran{Exit: 1, Errors: said + "\n"} })
	ctx := context.Background()
	_, listed := technology.Guests(ctx)
	_, addressed := technology.Address(ctx, "dev", contract.Behind, time.Second)
	for verb, err := range map[string]error{"Guests": listed, "Stop": technology.Stop(ctx, "dev"), "Address": addressed} {
		if err == nil || !strings.Contains(err.Error(), said) {
			t.Errorf("%s = %v; want what tart said, %q", verb, err, said)
		}
	}
}

func TestABootWhoseRunEndsFirstEndsWithTheLinesThatTellWhy(t *testing.T) {
	said := "Error: VZErrorDomain Code=1 the virtual machine stopped unexpectedly"
	technology := told(t, func(command system.Command) system.Ran {
		if command.Args[0] == "run" {
			return system.Ran{Exit: 1, Errors: said}
		}
		return system.Ran{Output: `[{"Name":"dev","Source":"local","Running":false}]`}
	})
	if err := technology.Boot(context.Background(), "dev", nil); err == nil || !strings.Contains(err.Error(), "tart run: "+said) {
		t.Fatalf("Boot = %v; want the run's own lines, %q", err, said)
	}
}

// invariant: a run writes its guest's serial console to a file of its own in the engine's folder of data, made empty
// before the run, and hands each share as one `--dir`, its folder, `ro` when the guest only reads it, and its tag; the
// console read after the run is what the guest wrote there, then what `tart run` said as it ended.
func TestARunWritesItsConsoleInTheEnginesFolderAndSharesEachFolderUnderItsTag(t *testing.T) {
	said := "Error: The virtual machine stopped unexpectedly."
	var ran []string
	technology := told(t, func(command system.Command) system.Ran {
		if command.Args[0] == "run" {
			ran = command.Args
			return system.Ran{Exit: 1, Errors: said + "\n"}
		}
		return system.Ran{Output: `[{"Name":"dev","Source":"local","Running":false}]`}
	})
	files := systemfake.NewFiles()
	if err := files.Make(context.Background(), "consoles"); err != nil {
		t.Fatal(err)
	}
	if err := files.Write(context.Background(), "consoles/dev", []byte("a line of the run before\n"), 0o600, system.Seen{}); err != nil {
		t.Fatal(err)
	}
	technology.Reads(files)
	shares := []contract.Share{{Folder: "/srv/src", Tag: "spwn-1"}, {Folder: "/srv/refs", Tag: "spwn-2", ReadOnly: true}}
	if err := technology.Boot(context.Background(), "dev", shares); err == nil {
		t.Fatal("a run that ended as it began booted")
	}
	want := []string{"run", "--no-graphics", "--serial-path", data + "/consoles/dev", "--dir=/srv/src:tag=spwn-1", "--dir=/srv/refs:ro,tag=spwn-2", "dev"}
	if !slices.Equal(ran, want) {
		t.Fatalf("tart was run as %q;\nwant %q", ran, want)
	}
	console, end, err := technology.Console(context.Background(), "dev")
	if err != nil || console != "" || end != said+"\n" {
		t.Fatalf("Console = %q, %q, %v; want the run before emptied, then what tart said", console, end, err)
	}
}

// invariant: a guest renamed takes its console with it, and what its last run said as it ended: read under its new
// name, none left under the old; a rename `tart` refuses carries nothing.
func TestARenameCarriesTheConsoleOfTheGuest(t *testing.T) {
	var runs [][]string
	refuse := false
	technology := told(t, func(command system.Command) system.Ran {
		runs = append(runs, command.Args)
		switch {
		case refuse:
			return system.Ran{Exit: 1, Errors: "VM \"dev\" is running\n"}
		case command.Args[0] == "run":
			return system.Ran{Exit: 1, Errors: "the run of dev ended\n"}
		case command.Args[0] == "rename":
			return system.Ran{}
		}
		return system.Ran{Output: `[{"Name":"dev","Source":"local","Running":false}]`}
	})
	ctx := context.Background()
	if err := technology.Boot(ctx, "dev", nil); err == nil {
		t.Fatal("a run that ended as it began booted")
	}
	files := systemfake.NewFiles()
	_ = files.Make(ctx, "consoles")
	_ = files.Write(ctx, "consoles/dev", []byte("the run of dev\n"), 0o600, system.Seen{})
	technology.Reads(files)
	refuse = true
	if err := technology.Rename(ctx, "dev", "build"); err == nil {
		t.Fatal("a rename tart refused answered nothing")
	}
	if console, _, _ := technology.Console(ctx, "dev"); console != "the run of dev\n" {
		t.Fatalf("a refused rename moved the console: dev holds %q", console)
	}
	refuse = false
	if err := technology.Rename(ctx, "dev", "build"); err != nil {
		t.Fatalf("Rename = %v", err)
	}
	if !slices.Equal(runs[len(runs)-1], []string{"rename", "dev", "build"}) {
		t.Fatalf("tart was run as %q; want one rename", runs[len(runs)-1])
	}
	if console, end, err := technology.Console(ctx, "build"); err != nil || console != "the run of dev\n" || end != "the run of dev ended\n" {
		t.Fatalf("Console of build = %q, %q, %v; want the run of dev and what it said as it ended", console, end, err)
	}
	if console, end, err := technology.Console(ctx, "dev"); err != nil || console != "" || end != "" {
		t.Fatalf("Console of dev = %q, %q, %v; want none left", console, end, err)
	}
}

// invariant: an image is fetched by `tart clone` of its source held to its digest; a tag is refused and runs nothing.
func TestAnImageIsFetchedByTartCloneOfItsDigest(t *testing.T) {
	const source = "ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd"
	var runs [][]string
	technology := told(t, func(command system.Command) system.Ran {
		runs = append(runs, command.Args)
		return none(command)
	})
	files := systemfake.NewFiles()
	_ = files.Make(context.Background(), path.Dir(configured("macos")))
	_ = files.Write(context.Background(), configured("macos"), []byte(`{"os":"darwin"}`), 0o600, system.Seen{})
	technology.Reads(files)
	if _, err := technology.Fetch(context.Background(), "macos", "ghcr.io/cirruslabs/macos-tahoe-base:latest"); err == nil || len(runs) != 0 {
		t.Fatalf("a fetch by tag = %v, ran %q; want it refused and nothing run", err, runs)
	}
	made, err := technology.Fetch(context.Background(), "macos", source)
	if err != nil || made.System != contract.MacOS || len(runs) != 3 || !slices.Equal(runs[1], []string{"clone", source, "macos"}) {
		t.Fatalf("Fetch = %v, %v, ran %q; want one clone of the digest, a guest running macOS", made, err, runs)
	}
}

// invariant: every guest `tart clone` makes, from a guest of the folder or from a registry, is given a hardware address
// of its own before anything can boot it. `tart clone` draws a new one only when a guest of its own folder holds the
// one it copies, so a guest fetched from a registry keeps the address the registry wrote, which the released Spwn's
// twin of that image holds in its own folder. A guest whose address could not be drawn is deleted, and its make fails.
func TestEveryCloneIsGivenAHardwareAddressOfItsOwnBeforeItCanBoot(t *testing.T) {
	const source = "ghcr.io/cirruslabs/ubuntu@sha256:5a6dcb63b71e7120ac2a08733377083232bb8cd3cc1b20e47c518b56f0f17f1f"
	ctx := context.Background()
	for _, c := range []struct {
		does  string
		make  func(technology *tart.Tart) (contract.Made, error)
		clone []string
	}{
		{"a guest made from a guest of the folder", func(technology *tart.Tart) (contract.Made, error) { return technology.Create(ctx, "dev", "base") }, []string{"clone", "base", "dev"}},
		{"a guest fetched from a registry", func(technology *tart.Tart) (contract.Made, error) { return technology.Fetch(ctx, "dev", source) }, []string{"clone", source, "dev"}},
	} {
		for _, refused := range []bool{false, true} {
			var runs [][]string
			technology := told(t, func(command system.Command) system.Ran {
				runs = append(runs, command.Args)
				if refused && command.Args[0] == "set" {
					return system.Ran{Exit: 1, Errors: "Error: the configuration of dev is locked\n"}
				}
				return none(command)
			})
			files := systemfake.NewFiles()
			files.Lay(configured("dev"), []byte(`{"os":"linux"}`), 0o600)
			technology.Reads(files)
			made, err := c.make(technology)
			want := [][]string{listing, c.clone, {"set", "dev", "--random-mac"}}
			if refused {
				want = append(want, []string{"delete", "dev"})
			}
			if !slices.EqualFunc(runs, want, slices.Equal) {
				t.Errorf("%s, its address refused %v: tart was run as %q;\nwant %q", c.does, refused, runs, want)
			}
			if refused != (err != nil) || (!refused && made.System != contract.Linux) {
				t.Errorf("%s, its address refused %v: %v, %v", c.does, refused, made, err)
			}
		}
	}
}

// invariant: a guest is made on the model of `tart` whole: listed, cloned, then given an address of its own by `tart
// set <name> --random-mac`, every run one the model answers; the address it ends with is neither its source's nor the
// one the clone alone drew.
func TestAGuestIsMadeOnTheModelOfTart(t *testing.T) {
	grounds, err := systems.Grounds()
	if err != nil {
		t.Fatal(err)
	}
	address := func(machine *systems.Machine, name string) string {
		config := machine.State.Files[machine.State.Home+"/"+tartmodel.Laid(name)]
		at := strings.Index(config, `"macAddress"`)
		if at < 0 {
			t.Fatalf("%s: no address in %q", name, config)
		}
		line, _, _ := strings.Cut(config[at:], "\n")
		return line
	}
	m := &modelled{machine: systems.MacOS().Boot(grounds["tart/two"])}
	technology, err := tart.New(&systemfake.Runner{Programs: map[string]systemfake.Program{binary: {Answers: m.answer}}}, data, binary)
	if err != nil {
		t.Fatal(err)
	}
	files := systemfake.NewFiles()
	files.Lay(configured("dev"), []byte(`{"os":"linux"}`), 0o600)
	made, err := technology.Reads(files).Create(context.Background(), "dev", "alpha")
	if err != nil || made.System != contract.Linux || len(m.findings) != 0 {
		t.Fatalf("Create on the model = %v, %v; the model answered no run of %q", made, err, m.findings)
	}
	cloned := systems.MacOS().Boot(grounds["tart/two"])
	if _, err := cloned.Run([]string{"tart", "clone", "alpha", "dev"}, ""); err != nil {
		t.Fatal(err)
	}
	if mine := address(m.machine, "dev"); mine == address(m.machine, "alpha") || mine == address(cloned, "dev") {
		t.Fatalf("dev holds %s; want an address neither alpha's nor the clone's alone", mine)
	}
}

// value: the line that lists the guests, and an answer of `tart` with no guest to list and nothing else to say.
var listing = []string{"list", "--format", "json"}

func none(command system.Command) system.Ran {
	if slices.Equal(command.Args, listing) {
		return system.Ran{Output: "[]"}
	}
	return system.Ran{}
}

// invariant: a clone that fails leaves no guest of its making: a guest the clone put in place before it failed, by an
// exit or by its run, is deleted, while a guest that stood under the name before the clone is never touched, the
// make refused as the name taken before `tart clone` runs.
func TestAFailedCloneLeavesNoGuestOfItsMaking(t *testing.T) {
	const source = "ghcr.io/cirruslabs/ubuntu@sha256:5a6dcb63b71e7120ac2a08733377083232bb8cd3cc1b20e47c518b56f0f17f1f"
	ctx := context.Background()
	dev := `[{"Name":"dev","Source":"local","Running":false,"Disk":50}]`
	for _, c := range []struct {
		does   string
		clone  func(command system.Command) system.Ran
		before string
		want   [][]string
		taken  bool
	}{
		{"a clone that exits 1 once its guest is in place", func(system.Command) system.Ran {
			return system.Ran{Exit: 1, Errors: "Error: pruning the cache failed\n"}
		}, "[]", [][]string{{"delete", "dev"}}, false},
		{"a clone whose run fails once its guest is in place", func(system.Command) system.Ran {
			return system.Ran{Output: strings.Repeat("x", 2<<20)}
		}, "[]", [][]string{{"delete", "dev"}}, false},
		{"a clone onto a guest there before", func(system.Command) system.Ran {
			return system.Ran{Exit: 1, Errors: "Error: VM \"dev\" already exists, use --overwrite to replace it\n"}
		}, dev, nil, true},
	} {
		for _, makes := range []func(technology *tart.Tart) (contract.Made, error){
			func(technology *tart.Tart) (contract.Made, error) { return technology.Create(ctx, "dev", "base") },
			func(technology *tart.Tart) (contract.Made, error) { return technology.Fetch(ctx, "dev", source) },
		} {
			cloned, acted := false, [][]string{}
			technology := told(t, func(command system.Command) system.Ran {
				switch command.Args[0] {
				case "list":
					if cloned {
						return system.Ran{Output: dev}
					}
					return system.Ran{Output: c.before}
				case "clone":
					cloned = true
					return c.clone(command)
				}
				acted = append(acted, command.Args)
				return system.Ran{}
			})
			_, err := makes(technology)
			if err == nil || c.taken != (codeOf(err) == string(contract.Taken.Code)) {
				t.Errorf("%s: %v; want it failed, taken %v", c.does, err, c.taken)
			}
			if !slices.EqualFunc(acted, c.want, slices.Equal) {
				t.Errorf("%s: tart was then run as %q; want %q", c.does, acted, c.want)
			}
			if c.taken && cloned {
				t.Errorf("%s: tart clone ran over a guest there before", c.does)
			}
		}
	}
}

// invariant: two makes of one name at once never undo each other: the second waits for the first, then finds its guest
// and is refused as the name taken, so a clone that fails is never followed by the delete of the guest the other made.
func TestTwoMakesOfOneNameAtOnceKeepTheGuestTheFirstMade(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx := context.Background()
		folder := &oneGuest{}
		gate, placed := make(chan struct{}), make(chan struct{})
		technology := told(t, func(command system.Command) system.Ran {
			switch command.Args[0] {
			case "list":
				return folder.list()
			case "clone":
				if folder.cloned() == 1 {
					<-gate
					folder.place()
					close(placed)
					return system.Ran{}
				}
				<-placed
				return system.Ran{Exit: 1, Errors: "Error: the registry did not answer\n"}
			case "delete":
				folder.remove()
			}
			return system.Ran{}
		})
		files := systemfake.NewFiles()
		files.Lay(configured("dev"), []byte(`{"os":"linux"}`), 0o600)
		technology.Reads(files)
		first, second := make(chan error, 1), make(chan error, 1)
		go func() {
			_, err := technology.Create(ctx, "dev", "base")
			first <- err
		}()
		synctest.Wait()
		go func() {
			_, err := technology.Create(ctx, "dev", "base")
			second <- err
		}()
		synctest.Wait()
		close(gate)
		if err := <-first; err != nil {
			t.Fatalf("the first make: %v", err)
		}
		refused := <-second
		if there, deletes := folder.read(); !there || deletes != 0 || refused == nil {
			t.Fatalf("after two makes of dev at once: the guest there %v, %d deletes, the second %v; want the first's guest kept, the second refused", there, deletes, refused)
		}
	})
}

// value: a folder of `tart` that may hold one guest, `dev`, and what was asked of it.
type oneGuest struct {
	mu      sync.Mutex
	there   bool
	clones  int
	deletes int
}

func (g *oneGuest) list() system.Ran {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.there {
		return system.Ran{Output: `[{"Name":"dev","Source":"local","Running":false,"Disk":50}]`}
	}
	return system.Ran{Output: "[]"}
}

func (g *oneGuest) cloned() int {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.clones++
	return g.clones
}

func (g *oneGuest) place() {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.there = true
}

func (g *oneGuest) remove() {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.deletes++
	g.there = false
}

func (g *oneGuest) read() (bool, int) {
	g.mu.Lock()
	defer g.mu.Unlock()
	return g.there, g.deletes
}

func TestAFolderOfDataThatIsNotTheEnginesOwnIsRefusedBeforeAnyRun(t *testing.T) {
	for _, folder := range []string{
		"",
		"spwn-next",
		"/proof/someone/.local/share/../share/spwn-next",
		"/proof/someone/.local/share/spwn-next/",
		"/proof/someone",
		"/proof/someone/.local/share/another",
		"/proof/someone/" + tartmodel.Home,
	} {
		runner := &systemfake.Runner{}
		if _, err := hypervisor.Tart(context.Background(), runner, owned(), systemfake.NewFiles(), folder); err == nil {
			t.Errorf("Tart(%q) is composed; want it refused", folder)
		}
		if len(runner.Asked()) != 0 {
			t.Errorf("Tart(%q) ran %v; want nothing run", folder, systemfake.Words(runner.Asked()))
		}
	}
	if _, err := hypervisor.Tart(context.Background(), &systemfake.Runner{}, owned(), sealed(macho), data); err != nil {
		t.Fatalf("Tart(%q) = %v; want it composed", data, err)
	}
}
