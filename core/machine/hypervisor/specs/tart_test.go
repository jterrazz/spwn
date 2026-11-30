package specs_test

import (
	"context"
	"slices"
	"strings"
	"sync"
	"testing"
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

// value: the engine's own folder of data in a home no proof reaches, and the folder of its machines inside it.
const (
	data   = "/Users/someone/.local/share/spwn-next"
	guests = data + "/vms"
	binary = "/opt/homebrew/bin/tart"
)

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
	if want := []string{"PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin", "TART_HOME=" + guests}; !slices.Equal(command.Env, want) {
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
	technology, err := tart.New(&systemfake.Runner{Programs: map[string]systemfake.Program{binary: {Answers: m.answer}}}, data, "")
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
	technology, err := tart.New(runner, data, "")
	if err != nil {
		t.Fatal(err)
	}
	technology.Poll = time.Millisecond
	ctx := context.Background()
	proof, _ := domain.Proved("dev", 1, contract.Marker{Read: true})
	_, _ = technology.Guests(ctx)
	_ = technology.Boot(ctx, "dev")
	_ = technology.Bridge(ctx, "dev", "en0", proof)
	_, _ = technology.Address(ctx, "dev", contract.Behind, time.Second)
	_, _ = technology.Address(ctx, "dev", contract.Bridged, time.Second)
	_ = technology.Stop(ctx, "dev")
	_ = technology.Delete(ctx, "dev")
	_, _ = technology.Exec(ctx, "dev", []string{"true"})
	_, _ = technology.Interface(ctx)
	runs := map[string]bool{}
	for _, command := range runner.Asked() {
		runs[command.Program+" "+strings.Join(command.Args, " ")] = true
		told := slices.DeleteFunc(slices.Clone(command.Env), func(variable string) bool { return !strings.HasPrefix(variable, "TART_HOME=") })
		if !slices.Equal(told, []string{"TART_HOME=" + guests}) {
			t.Errorf("%s %v is told %v; want TART_HOME=%s once", command.Program, command.Args, told, guests)
		}
		if len(command.Env) != 2 || slices.ContainsFunc(command.Env, func(variable string) bool { return strings.HasPrefix(variable, "HOME=") }) {
			t.Errorf("%s %v is handed %v; want PATH and TART_HOME alone", command.Program, command.Args, command.Env)
		}
	}
	for _, run := range []string{
		"tart list --format json",
		"tart run --no-graphics dev",
		"tart run --no-graphics --net-bridged en0 dev",
		"tart ip dev --wait 1",
		"tart ip dev --wait 1 --resolver arp",
		"tart stop --timeout 30 dev",
		"tart delete dev",
		"tart exec dev true",
		"route -n get default",
	} {
		if !runs[run] {
			t.Errorf("`%s` was never run: the proof covers every run the adapter makes", run)
		}
	}
}

func told(t *testing.T, answers func(system.Command) system.Ran) *tart.Tart {
	t.Helper()
	technology, err := tart.New(&systemfake.Runner{Programs: map[string]systemfake.Program{binary: {Answers: answers}}}, data, "")
	if err != nil {
		t.Fatal(err)
	}
	technology.Poll = time.Millisecond
	return technology
}

func TestAnImageTartCachedFromARegistryIsNoGuest(t *testing.T) {
	technology := told(t, func(system.Command) system.Ran {
		return system.Ran{Output: `[{"Name":"ghcr.io/cirruslabs/macos-tahoe-base:latest","Source":"OCI","Running":false},{"Name":"dev","Source":"local","Running":true}]`}
	})
	guests, err := technology.Guests(context.Background())
	if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "dev", Running: true}}) {
		t.Fatalf("Guests = %v, %v; want dev alone", guests, err)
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
	if err := technology.Boot(context.Background(), "dev"); err == nil || !strings.Contains(err.Error(), "tart run: "+said) {
		t.Fatalf("Boot = %v; want the run's own lines, %q", err, said)
	}
}

func TestAFolderOfDataThatIsNotTheEnginesOwnIsRefusedBeforeAnyRun(t *testing.T) {
	for _, folder := range []string{
		"",
		"spwn-next",
		"/Users/someone/.local/share/../share/spwn-next",
		"/Users/someone/.local/share/spwn-next/",
		"/Users/someone",
		"/Users/someone/.local/share/another",
		"/Users/someone/" + tartmodel.Home,
	} {
		runner := &systemfake.Runner{}
		if _, err := hypervisor.Tart(runner, folder, ""); err == nil {
			t.Errorf("Tart(%q) is composed; want it refused", folder)
		}
		if len(runner.Asked()) != 0 {
			t.Errorf("Tart(%q) ran %v; want nothing run", folder, runner.Asked())
		}
	}
	if _, err := hypervisor.Tart(&systemfake.Runner{}, data, ""); err != nil {
		t.Fatalf("Tart(%q) = %v; want it composed", data, err)
	}
}

// invariant: `tart` is looked for on the PATH the engine was given before the folders Homebrew and the system keep,
// and that PATH is the only thing of the engine's environment a run is handed.
func TestTartIsLookedForOnTheEnginesPathFirst(t *testing.T) {
	runner := &systemfake.Runner{Programs: map[string]systemfake.Program{"/Users/someone/bin/tart": {Says: "[]"}}}
	technology, err := tart.New(runner, data, "/Users/someone/bin")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := technology.Guests(context.Background()); err != nil {
		t.Fatalf("Guests = %v; want the tart of the engine's PATH asked", err)
	}
	want := []string{"PATH=/Users/someone/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin", "TART_HOME=" + guests}
	if asked := runner.Asked(); len(asked) != 1 || !slices.Equal(asked[0].Env, want) {
		t.Fatalf("asked %v; want one run handed %v", asked, want)
	}
}
