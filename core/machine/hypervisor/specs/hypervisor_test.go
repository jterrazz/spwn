package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"slices"
	"testing"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/hypervisor"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/application/gateway"
	"spwn.sh/core/machine/hypervisor/internal/domain"
	"spwn.sh/core/machine/hypervisor/specs/contracttest"
	"spwn.sh/core/machine/hypervisor/specs/fake"
)

func TestTheFakeKeepsTheContractOfTheTechnology(t *testing.T) {
	open := func(_ *testing.T, guests ...contract.Guest) gateway.Technology { return fake.New(guests...) }
	contracttest.Technology(t, open)
	contracttest.Boots(t, open)
}

func TestACommandThatFailsInARunningGuestIsAnAnswerWithItsStatus(t *testing.T) {
	technology := fake.New(contract.Guest{Name: "dev", Running: true}).Answers("false", contract.Ran{Output: "no\n", Exit: 3})
	ran, err := hypervisor.Over(technology).Exec(context.Background(), "dev", []string{"false"})
	if err != nil || ran != (contract.Ran{Output: "no\n", Exit: 3}) {
		t.Fatalf("Exec = %v, %v; want its output and status 3", ran, err)
	}
}

// value: a stopped macOS guest that leases 192.168.64.5 behind the Mac and 10.0.0.5 on the network.
func macOS() *fake.Technology {
	return fake.New(contract.Guest{Name: "dev"}).Leases("dev", contract.Behind, "192.168.64.5").Leases("dev", contract.Bridged, "10.0.0.5")
}

func code(t *testing.T, err error, want failure.Mode) {
	t.Helper()
	var said *failure.Error
	if !errors.As(err, &said) || said.Mode.Code != want.Code {
		t.Fatalf("err = %v; want %s", err, want.Code)
	}
}

func asked(t *testing.T, technology *fake.Technology, want ...string) {
	t.Helper()
	if got := technology.Asked(); !slices.Equal(got, want) {
		t.Fatalf("asked the technology %q;\nwant %q", got, want)
	}
}

func TestAStartOntoTheNetworkBootsBehindTheMacLocksStopsThenBootsBridged(t *testing.T) {
	technology, lockdown := macOS(), &fake.Lockdown{}
	if err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Bridged, lockdown, nil); err != nil {
		t.Fatal(err)
	}
	asked(t, technology, "boot dev", "address dev behind", "stop dev", "onto dev en0")
	if !slices.Equal(lockdown.Asked(), []string{"dev at 192.168.64.5"}) {
		t.Fatalf("the lockdown ran at %q; want once, behind the Mac", lockdown.Asked())
	}
	if where := technology.Where("dev"); where != "en0" {
		t.Fatalf("dev runs %q; want bridged onto en0", where)
	}
}

func TestALockdownCutBeforeItLockedNeverBootsBridgedAndIsStopped(t *testing.T) {
	for name, ends := range map[string]fake.Outcome{"cut": fake.Cut, "no marker read": fake.Unmarked} {
		t.Run(name, func(t *testing.T) {
			technology := macOS()
			err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Bridged, &fake.Lockdown{Ends: ends}, nil)
			code(t, err, contract.Unlocked)
			asked(t, technology, "boot dev", "address dev behind", "stop dev")
			if where := technology.Where("dev"); where != "" {
				t.Fatalf("dev runs %q; want it stopped", where)
			}
		})
	}
}

func TestAnUnlockedGuestWithNoAddressIsStoppedAndSaysWhy(t *testing.T) {
	technology, lockdown := fake.New(contract.Guest{Name: "dev"}), &fake.Lockdown{}
	err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Bridged, lockdown, nil)
	code(t, err, contract.Unaddressed)
	asked(t, technology, "boot dev", "address dev behind", "stop dev")
	if len(lockdown.Asked()) != 0 || technology.Where("dev") != "" {
		t.Fatalf("the lockdown ran at %q and dev runs %q; want no lockdown and dev stopped", lockdown.Asked(), technology.Where("dev"))
	}
}

func TestEveryStartOntoTheNetworkRunsBehindTheMacFirst(t *testing.T) {
	technology, lockdown := macOS(), &fake.Lockdown{}
	machines := hypervisor.Over(technology)
	ctx := context.Background()
	if err := machines.Start(ctx, "dev", contract.Bridged, lockdown, nil); err != nil {
		t.Fatal(err)
	}
	if err := machines.Stop(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	if err := machines.Start(ctx, "dev", contract.Bridged, lockdown, nil); err != nil {
		t.Fatalf("the second start onto the network: %v", err)
	}
	if err := machines.Stop(ctx, "dev"); err != nil {
		t.Fatalf("the second stop: %v", err)
	}
	once := []string{"boot dev", "address dev behind", "stop dev", "onto dev en0", "stop dev"}
	asked(t, technology, slices.Concat(once, once)...)
}

func TestABridgedStartWithNoDefaultInterfaceIsRefusedAndBootsNothing(t *testing.T) {
	technology := macOS().Onto("")
	err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Bridged, &fake.Lockdown{}, nil)
	code(t, err, contract.Unbridged)
	asked(t, technology)
}

func TestAStartOntoTheNetworkWithNoLockdownIsRefusedAndBootsNothing(t *testing.T) {
	technology := macOS()
	err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Bridged, nil, nil)
	code(t, err, contract.Unguarded)
	asked(t, technology)
}

func TestAStartBehindTheMacBootsAtOnceAndRunsNoLockdown(t *testing.T) {
	technology, lockdown := macOS(), &fake.Lockdown{}
	if err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Behind, lockdown, nil); err != nil {
		t.Fatal(err)
	}
	asked(t, technology, "boot dev")
	if len(lockdown.Asked()) != 0 || technology.Where("dev") != "behind" {
		t.Fatalf("the lockdown ran at %q and dev runs %q; want no lockdown, behind the Mac", lockdown.Asked(), technology.Where("dev"))
	}
}

func TestAStopTheHypervisorRefusesIsNeverSaidDone(t *testing.T) {
	technology := fake.New(contract.Guest{Name: "dev", Running: true}).Unstoppable("dev")
	err := hypervisor.Over(technology).Stop(context.Background(), "dev")
	code(t, err, contract.Unstopped)
	asked(t, technology, "stop dev", "stop dev", "stop dev")
	if technology.Where("dev") == "" {
		t.Fatal("dev is said stopped; the hypervisor still runs it")
	}
}

func TestAGuestThatCannotBeStoppedAfterItsLockdownIsNeverBootedBridged(t *testing.T) {
	technology := macOS().Unstoppable("dev")
	err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Bridged, &fake.Lockdown{}, nil)
	code(t, err, contract.Unstopped)
	asked(t, technology, "boot dev", "address dev behind", "stop dev", "stop dev", "stop dev")
}

// invariant: the engine is killed between the two boots: its memory, and the proof in it, die with it. The next engine
// reads the run it finds again or stops it, and boots nothing onto the network.
func TestAnEngineKilledBetweenTheTwoBootsLeavesNoBridgedRun(t *testing.T) {
	for name, ends := range map[string]fake.Outcome{"read again locked down": fake.Locks, "not read": fake.Unmarked, "cut": fake.Cut} {
		t.Run(name, func(t *testing.T) {
			technology := macOS()
			ctx := context.Background()
			if err := technology.Boot(ctx, "dev", nil); err != nil {
				t.Fatal(err)
			}
			stopped, err := hypervisor.Over(technology).Opened(ctx, []string{"dev"}, &fake.Lockdown{Ends: ends})
			if err != nil {
				t.Fatal(err)
			}
			if slices.ContainsFunc(technology.Asked(), func(said string) bool { return said == "onto dev en0" }) {
				t.Fatalf("asked %q: the next engine booted dev onto the network", technology.Asked())
			}
			if ends == fake.Locks {
				if len(stopped) != 0 || technology.Where("dev") != "behind" {
					t.Fatalf("stopped %v, dev runs %q; want it kept behind the Mac", stopped, technology.Where("dev"))
				}
				return
			}
			if len(stopped) != 1 || stopped[0].Name != "dev" || stopped[0].Cause == "" || technology.Where("dev") != "" {
				t.Fatalf("stopped %v, dev runs %q; want dev stopped with its cause", stopped, technology.Where("dev"))
			}
		})
	}
}

func TestAnEngineThatOpensLeavesAGuestBehindTheMacAsItFindsIt(t *testing.T) {
	technology := macOS()
	if err := technology.Boot(context.Background(), "dev", nil); err != nil {
		t.Fatal(err)
	}
	stopped, err := hypervisor.Over(technology).Opened(context.Background(), nil, &fake.Lockdown{Ends: fake.Cut})
	if err != nil || len(stopped) != 0 || technology.Where("dev") != "behind" {
		t.Fatalf("stopped %v, %v, dev runs %q; want it left running behind the Mac", stopped, err, technology.Where("dev"))
	}
}

func TestAProofOfLockdownHasNoFieldABookCouldHold(t *testing.T) {
	proof, proved := domain.Proved("dev", 1, contract.Marker{Read: true})
	if !proved {
		t.Fatal("a marker read gives no proof")
	}
	kind := reflect.TypeOf(proof)
	for i := range kind.NumField() {
		if kind.Field(i).IsExported() {
			t.Fatalf("Proof.%s is exported: a book could hold it", kind.Field(i).Name)
		}
	}
	if said, err := json.Marshal(proof); err != nil || string(said) != "{}" {
		t.Fatalf("a proof says %s, %v; want nothing", said, err)
	}
	var read domain.Proof
	if err := json.Unmarshal([]byte(`{"guest":"dev","run":1}`), &read); err != nil || read.Of("dev", 1) {
		t.Fatalf("a description read back is a proof of dev: %v", err)
	}
	if _, proved := domain.Proved("dev", 1, contract.Marker{}); proved {
		t.Fatal("a marker that was not read gives a proof")
	}
}

// invariant: a machine's start shares each folder under its own tag, the ones it may only read marked so.
func TestAStartSharesEachFolderUnderItsOwnTag(t *testing.T) {
	technology := fake.New(contract.Guest{Name: "dev"})
	shares := []contract.Share{{Folder: "/Users/me/src", Tag: "spwn-1"}, {Folder: "/Users/me/refs", Tag: "spwn-2", ReadOnly: true}}
	if err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Behind, nil, shares); err != nil {
		t.Fatal(err)
	}
	asked(t, technology, "boot dev share /Users/me/src spwn-1 share /Users/me/refs spwn-2 ro")
}

// invariant: the run behind the Mac that reads a guest's lockdown is handed no folder of the Mac: the shares go to
// the run onto the network alone, once the guest was read locked down.
func TestAGuestNotYetReadLockedDownIsHandedNoFolder(t *testing.T) {
	technology := macOS()
	shares := []contract.Share{{Folder: "/Users/me/src", Tag: "spwn-1"}}
	if err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Bridged, &fake.Lockdown{}, shares); err != nil {
		t.Fatal(err)
	}
	asked(t, technology, "boot dev", "address dev behind", "stop dev", "onto dev en0 share /Users/me/src spwn-1")
}

// invariant: a share that is no absolute clean folder, the root, or a path holding a word `tart` splits a share by is
// refused before anything boots.
func TestAShareTheHypervisorCouldMisreadIsRefusedBeforeAnyBoot(t *testing.T) {
	for _, share := range []contract.Share{
		{Folder: "src", Tag: "spwn-1"},
		{Folder: "/", Tag: "spwn-1"},
		{Folder: "/Users/me/../me/src", Tag: "spwn-1"},
		{Folder: "/Users/me/src/", Tag: "spwn-1"},
		{Folder: "/Users/me/a:ro", Tag: "spwn-1"},
		{Folder: "/Users/me/a,tag=x", Tag: "spwn-1"},
		{Folder: "/Users/me/src", Tag: "spwn 1"},
		{Folder: "/Users/me/src", Tag: ""},
	} {
		technology := fake.New(contract.Guest{Name: "dev"})
		err := hypervisor.Over(technology).Start(context.Background(), "dev", contract.Behind, nil, []contract.Share{share})
		code(t, err, contract.Unshared)
		asked(t, technology)
	}
}

// invariant: an image of a registry is fetched by its digest alone; a tag is refused before the technology is asked.
func TestAnImageIsFetchedByItsDigestAlone(t *testing.T) {
	const source = "ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd"
	technology := fake.New().Registry(source, contract.MacOS).Registry("ghcr.io/cirruslabs/macos-tahoe-base:latest", contract.MacOS)
	machines := hypervisor.Over(technology)
	_, err := machines.Fetch(context.Background(), "macos", "ghcr.io/cirruslabs/macos-tahoe-base:latest")
	code(t, err, contract.Unpinned)
	asked(t, technology)
	made, err := machines.Fetch(context.Background(), "macos", source)
	if err != nil || made.System != contract.MacOS {
		t.Fatalf("Fetch = %v, %v; want a guest running macOS", made, err)
	}
	asked(t, technology, "fetch macos "+source)
}

// invariant: a console is the last meaningful lines of what the guest wrote, then the last of what its hypervisor
// said; the escapes of a terminal and blank lines are left out, and zero lines is all of them.
func TestTheConsoleIsItsLastMeaningfulLinesThenTheHypervisorsOwn(t *testing.T) {
	esc := "\x1b"
	written := "[    0.000000] Booting Linux\r\n\n" + esc + "[0;32m  OK  " + esc + "[0m Started k3s.service.\r\n" + esc + "[?25h\n[ 4127.6] k3s.service: Main process exited\n[ 4131.0] Reached target Power-Off.\n"
	technology := fake.New(contract.Guest{Name: "dev"}).Wrote("dev", written, "\nError: The virtual machine stopped unexpectedly.\n")
	machines := hypervisor.Over(technology)
	if lines, err := machines.Console(context.Background(), "lab", 40); err != nil || len(lines) != 0 {
		t.Fatalf("a guest that never ran has %q, %v; want none", lines, err)
	}
	lines, err := machines.Console(context.Background(), "dev", 2)
	want := []string{"[ 4127.6] k3s.service: Main process exited", "[ 4131.0] Reached target Power-Off.", "Error: The virtual machine stopped unexpectedly."}
	if err != nil || !slices.Equal(lines, want) {
		t.Fatalf("the last 2 of each = %q, %v;\nwant %q", lines, err, want)
	}
	all, err := machines.Console(context.Background(), "dev", 0)
	if err != nil || len(all) != 5 || all[1] != "  OK   Started k3s.service." {
		t.Fatalf("the whole console = %q, %v; want five lines, the words alone", all, err)
	}
}
