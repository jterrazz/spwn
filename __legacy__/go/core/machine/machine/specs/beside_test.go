package specs_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	system "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
	mac "spwn.sh/core/machine/machine/specs/replaced"
)

func homeHolding(files *systemfake.Files) func(context.Context) (machine.Home, error) {
	return func(context.Context) (machine.Home, error) {
		return machine.Home{Path: "/proof/owner", Files: files, Account: "/proof/owner"}, nil
	}
}

func codeOf(err error) string {
	var known *failure.Error
	if !errors.As(err, &known) {
		return ""
	}
	return string(known.Mode.Code)
}

// invariant: the engine's own machines compose only in a home that holds the owner's marker, a plain file, whatever
// else runs on the Mac, the released Spwn's engine among it; each refusal names the marker.
func TestTheEnginesOwnMachinesComposeOnlyBehindTheMarker(t *testing.T) {
	ctx := context.Background()
	files := systemfake.NewFiles()

	err := machine.Allowed(ctx, homeHolding(files))
	if codeOf(err) != string(contract.Unmarked.Code) || !failureNames(err, machine.MarkerSaid) {
		t.Errorf("a home with no marker: %v, want %s naming %s", err, contract.Unmarked.Code, machine.MarkerSaid)
	}
	if machine.Marker != ".config/spwn-next/own-machines" {
		t.Errorf("the marker is %q", machine.Marker)
	}
	files.Folder(".config/spwn-next/own-machines")
	if err := machine.Allowed(ctx, homeHolding(files)); codeOf(err) != string(contract.Unmarked.Code) {
		t.Errorf("a marker that is a folder: %v, want %s", err, contract.Unmarked.Code)
	}

	marked := systemfake.NewFiles()
	marked.Lay(machine.Marker, nil, 0o600)
	if err := machine.Allowed(ctx, homeHolding(marked)); err != nil {
		t.Errorf("a marked home: %v, want composed: the marker alone decides", err)
	}
	failing := func(context.Context) (machine.Home, error) { return machine.Home{}, errors.New("no home") }
	if err := machine.Allowed(ctx, failing); codeOf(err) != string(contract.Unmarked.Code) {
		t.Errorf("a home that cannot be opened: %v, want %s", err, contract.Unmarked.Code)
	}
}

func failureNames(err error, subject string) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Subject == subject
}

// invariant: the engine's own hypervisor makes, fetches, renames onto and boots no guest under a name the released
// Spwn holds on this Mac, a machine its command line lists for this Mac, running or stopped, in any case, a name its
// own words would refuse included. Each refusal is `machine.released` and says the released Spwn runs a machine of
// that name, and nothing of it reaches the hypervisor; a name it holds on another Mac is free, and a list that cannot
// be read, or a home not opened, refuses every make and boot, `machine.host-failed`, saying why.
func TestNoGuestIsMadeOrBootedUnderANameTheReleasedSpwnHolds(t *testing.T) {
	ctx := context.Background()
	const source = "ghcr.io/cirruslabs/ubuntu@sha256:5a6dcb63b71e7120ac2a08733377083232bb8cd3cc1b20e47c518b56f0f17f1f"
	world := &mac.Released{Listed: []mac.Listed{{Name: "dev", State: "running"}, {Name: "Lab", State: "stopped"}, {Name: "far", State: "running", Elsewhere: true}}}
	technology := hypervisorfake.New(guests.Guest{Name: "base"}, guests.Guest{Name: "mine"}, guests.Guest{Name: "dev"}).Registry(source, guests.Linux)
	beside := func(runner system.Runner, home func(context.Context) (string, error)) guests.Hypervisor {
		open := machine.Beside(runner, world.Installs(), home, mac.Variable).Over(func(context.Context) (guests.Hypervisor, error) {
			return hypervisorfake.Hypervisor{Technology: technology}, nil
		})
		opened, err := open(ctx)
		if err != nil {
			t.Fatal(err)
		}
		return opened
	}
	acts := func(opened guests.Hypervisor, name string) map[string]error {
		_, created := opened.Create(ctx, name, "base")
		_, fetched := opened.Fetch(ctx, name, source)
		return map[string]error{
			"made":       created,
			"fetched":    fetched,
			"renamed to": opened.Rename(ctx, "mine", name),
			"booted":     opened.Start(ctx, name, guests.Behind, nil, nil),
		}
	}
	opened := beside(world.Runner(), mac.Home)
	for _, name := range []string{"dev", "lab"} {
		for act, err := range acts(opened, name) {
			if codeOf(err) != string(contract.Released.Code) || !strings.Contains(err.Error(), "the released Spwn runs a machine of that name on this Mac") {
				t.Errorf("a guest %s under %s, which the released Spwn runs: %v; want %s naming the released Spwn", act, name, err, contract.Released.Code)
			}
		}
	}
	if asked := technology.Asked(); len(asked) != 0 {
		t.Errorf("the hypervisor was asked %q under names the released Spwn holds; want nothing", asked)
	}
	if _, err := opened.Create(ctx, "far", "base"); err != nil {
		t.Errorf("a guest made under the name of a machine the released Spwn runs on another Mac: %v; want it made", err)
	}
	if err := opened.Start(ctx, "far", guests.Behind, nil, nil); err != nil {
		t.Errorf("that guest booted: %v; want it booted", err)
	}

	homeless := func(context.Context) (string, error) { return "", errors.New("no home") }
	for unread, opened := range map[string]guests.Hypervisor{
		"its list cannot be run": beside(&systemfake.Runner{}, mac.Home),
		"no home was opened":     beside(world.Runner(), homeless),
	} {
		for act, err := range acts(opened, "other") {
			if codeOf(err) != string(contract.HostFailed.Code) || !strings.Contains(err.Error(), "the released Spwn") {
				t.Errorf("a guest %s under other while %s: %v; want %s, naming the released Spwn", act, unread, err, contract.HostFailed.Code)
			}
		}
	}
	if asked := technology.Asked(); len(asked) != 2 {
		t.Errorf("the hypervisor was asked %q; want far made and booted alone", asked)
	}
	held := machine.Beside(world.Runner(), world.Installs(), mac.Home, mac.Variable)
	if why, err := held.Holds(ctx, "LAB"); err != nil || !strings.Contains(why, "the released Spwn runs a machine of that name") {
		t.Errorf("Holds(LAB) = %q, %v; want the released Spwn's Lab named", why, err)
	}
	if why, err := held.Holds(ctx, "far"); err != nil || why != "" {
		t.Errorf("Holds(far) = %q, %v; want it free: the released Spwn runs it on another Mac", why, err)
	}
	released := machine.Replaced(world.Runner(), world.Installs(), mac.Home, mac.Variable, nil, false, false)
	if names, err := released.Names(ctx); err != nil || !slices.Equal(names, []string{"dev"}) {
		t.Errorf("the names acted on = %v, %v; want dev alone: no act reaches a name the engine's words refuse", names, err)
	}
	router := &call.Router{}
	router.List(released.Calls...)
	fleet, err := call.Ask(ctx, router, contract.List, contract.FleetInput{})
	shownLab := contract.Machine{Name: "Lab", State: "stopped", Refused: machine.Unnamed}
	if err != nil || !fleet.Refused || len(fleet.Machines) != 2 || fleet.Machines[0] != shownLab || fleet.Machines[1].Name != "dev" {
		t.Errorf("the released Spwn's fleet = %+v, %v; want Lab shown, saying why nothing is done to it here, then dev", fleet, err)
	}
}
