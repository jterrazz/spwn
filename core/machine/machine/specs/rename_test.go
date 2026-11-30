package specs_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/own"
	"spwn.sh/core/machine/machine/specs/fake"
	"spwn.sh/core/machine/machine/specs/gatewaytest"
)

// value: a history some part keeps of each machine, keyed by its name, as the engine hands its store to the fleet.
const history = "example.history"

// value: a machine the engine made and pinned, sharing a folder, with a history kept of it, beside another machine
// whose rows no rename of the first may touch.
func renamable(t *testing.T) (*hypervisorfake.Technology, *record.Process, *own.Host) {
	t.Helper()
	technology := hypervisorfake.New(guests.Guest{Name: gatewaytest.Image}, guests.Guest{Name: "dev"}, guests.Guest{Name: "lab"})
	shelf := record.InProcess()
	pinned, err := own.Written(own.Record{Name: "dev", Image: gatewaytest.Image, System: "linux", Made: made.Format(time.RFC3339), Mounts: []string{"code"}, HostKey: hypervisorfake.HostKey})
	if err != nil {
		t.Fatal(err)
	}
	shelf.Plant(own.Store.Name, "dev", pinned)
	keep(t, shelf, "lab", "linux")
	shelf.Plant(history, "dev", []byte(`{"documents":["follows dev.yaml"]}`))
	shelf.Plant(history, "lab", []byte(`{"documents":["follows lab.yaml"]}`))
	host := owned(technology, shelf)
	host.Carries = []record.Carry{record.Keyed(history)}
	return technology, shelf, host
}

func rows(t *testing.T, shelf *record.Process, store string) []string {
	t.Helper()
	listed, err := shelf.List(context.Background(), store)
	if err != nil {
		t.Fatal(err)
	}
	keys := make([]string, len(listed))
	for i, row := range listed {
		keys[i] = row.Key
	}
	return keys
}

func names(t *testing.T, technology *hypervisorfake.Technology) []string {
	t.Helper()
	listed, err := technology.Guests(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	var named []string
	for _, guest := range listed {
		named = append(named, guest.Name)
	}
	return named
}

// invariant: a machine renamed takes every record that names it: its record, the pin and the folders it holds, and
// each history the engine hands, under its new name alone; its guest is renamed, and no row of another machine moves.
func TestARenameCarriesEveryRecordOfTheMachine(t *testing.T) {
	ctx := context.Background()
	technology, shelf, host := renamable(t)
	if err := host.Rename(ctx, "dev", "build"); err != nil {
		t.Fatalf("Rename = %v", err)
	}
	if got := names(t, technology); !slices.Equal(got, []string{gatewaytest.Image, "build", "lab"}) {
		t.Errorf("guests = %v; want base, build, lab", got)
	}
	if got := rows(t, shelf, own.Store.Name); !slices.Equal(got, []string{"build", "lab"}) {
		t.Errorf("records = %v; want build and lab", got)
	}
	if got := rows(t, shelf, history); !slices.Equal(got, []string{"build", "lab"}) {
		t.Errorf("history = %v; want build and lab", got)
	}
	kept, found, err := host.Book.Get(ctx, "build")
	if err != nil || !found || kept.Name != "build" || kept.HostKey != hypervisorfake.HostKey || !slices.Equal(kept.Mounts, []string{"code"}) || kept.Renaming != "" {
		t.Errorf("the record of build = %+v, %v, %v; want dev's, named build, its pin and folder kept, no rename said", kept, found, err)
	}
	if pin, err := host.Pinned(ctx, "build"); err != nil || pin == "" {
		t.Errorf("Pinned(build) = %q, %v; want the pin dev held", pin, err)
	}
	fleet, err := host.Machines(ctx)
	if err != nil || len(fleet) != 2 || fleet[0].Name != "build" || fleet[1].Name != "lab" {
		t.Errorf("the fleet = %+v, %v; want build and lab", fleet, err)
	}
}

// invariant: a rename refused leaves the machine whole under its old name: a name a guest or a record holds, and a
// machine that runs, each refused before the hypervisor is asked to rename anything; and a history already kept under
// the new name, which the step of the memory refuses after the guest was renamed, so the guest is put back.
func TestARenameRefusedLeavesTheOldNameWhole(t *testing.T) {
	ctx := context.Background()
	for _, refusal := range []struct {
		name, to string
		lay      func(*hypervisorfake.Technology, *record.Process)
		mode     failure.Mode
		moved    bool
	}{
		{"onto a guest", "lab", func(*hypervisorfake.Technology, *record.Process) {}, contract.Taken, false},
		{"onto a record", "gone", func(_ *hypervisorfake.Technology, shelf *record.Process) { keep(t, shelf, "gone", "linux") }, contract.Taken, false},
		{"onto a history", "spare", func(_ *hypervisorfake.Technology, shelf *record.Process) {
			shelf.Plant(history, "spare", []byte(`{"documents":[]}`))
		}, contract.Taken, true},
		{"while it runs", "build", func(technology *hypervisorfake.Technology, _ *record.Process) {
			if err := technology.Boot(ctx, "dev", nil); err != nil {
				t.Fatal(err)
			}
		}, contract.Running, false},
	} {
		t.Run(refusal.name, func(t *testing.T) {
			technology, shelf, host := renamable(t)
			refusal.lay(technology, shelf)
			var said *failure.Error
			if err := host.Rename(ctx, "dev", refusal.to); !errors.As(err, &said) || said.Mode.Code != refusal.mode.Code {
				t.Fatalf("Rename = %v; want %s", err, refusal.mode.Code)
			}
			asked := slices.ContainsFunc(technology.Asked(), func(asked string) bool { return strings.HasPrefix(asked, "rename ") })
			if asked != refusal.moved {
				t.Errorf("the hypervisor was asked a rename: %v; want %v", asked, refusal.moved)
			}
			if got := names(t, technology); !slices.Contains(got, "dev") || slices.Contains(got, refusal.to) && refusal.to != "lab" {
				t.Errorf("guests = %v; want dev under its own name", got)
			}
			kept, found, err := host.Book.Get(ctx, "dev")
			if err != nil || !found || kept.HostKey != hypervisorfake.HostKey || kept.Renaming != "" {
				t.Errorf("the record of dev = %+v, %v, %v; want it whole, no rename said", kept, found, err)
			}
			if got := rows(t, shelf, history); !slices.Contains(got, "dev") {
				t.Errorf("history = %v; want dev's kept", got)
			}
		})
	}
}

// invariant: an engine that ended in a rename leaves a record that says it; the next read puts the machine back whole
// under its old name, its guest renamed back when it had moved, and lists it there.
func TestARenameCutShortIsPutBackUnderTheOldName(t *testing.T) {
	ctx := context.Background()
	for _, cut := range []struct {
		name        string
		guestMoved  bool
		wantRenames []string
	}{
		{"before its guest was renamed", false, nil},
		{"after its guest was renamed", true, []string{"rename build dev"}},
	} {
		t.Run(cut.name, func(t *testing.T) {
			technology, shelf, host := renamable(t)
			err := host.Book.Amend(ctx, "dev", func(kept own.Record, _ bool) ([]byte, error) {
				kept.Renaming = "build"
				return own.Written(kept)
			})
			if err != nil {
				t.Fatal(err)
			}
			if cut.guestMoved {
				if err := technology.Rename(ctx, "dev", "build"); err != nil {
					t.Fatal(err)
				}
			}
			before := len(technology.Asked())
			fleet, err := host.Machines(ctx)
			if err != nil || len(fleet) != 2 || fleet[0].Name != "dev" {
				t.Fatalf("the fleet = %+v, %v; want dev back, then lab", fleet, err)
			}
			var renames []string
			for _, asked := range technology.Asked()[before:] {
				if len(asked) > 6 && asked[:6] == "rename" {
					renames = append(renames, asked)
				}
			}
			if !slices.Equal(renames, cut.wantRenames) {
				t.Errorf("the hypervisor was asked %v; want %v", renames, cut.wantRenames)
			}
			kept, _, err := host.Book.Get(ctx, "dev")
			if err != nil || kept.Renaming != "" || kept.HostKey != hypervisorfake.HostKey {
				t.Errorf("the record of dev = %+v, %v; want it whole, no rename said", kept, err)
			}
			if got := rows(t, shelf, history); !slices.Equal(got, []string{"dev", "lab"}) {
				t.Errorf("history = %v; want dev and lab", got)
			}
		})
	}
}

// value: a hypervisor whose rename renames the guest, then ends the engine that asked it, as a Mac that loses power.
type dying struct{ hypervisorfake.Hypervisor }

func (d dying) Rename(ctx context.Context, from, to string) error {
	if err := d.Hypervisor.Rename(ctx, from, to); err != nil {
		return err
	}
	panic("the engine ended")
}

// invariant: an engine that ends the moment its guest was renamed leaves the record saying the rename, so the next
// engine puts the machine back whole under its old name at its first read.
func TestAnEngineThatEndsInARenameLeavesTheOldNameWhole(t *testing.T) {
	ctx := context.Background()
	technology, shelf, host := renamable(t)
	host.Open = func(context.Context) (guests.Hypervisor, error) {
		return dying{hypervisorfake.Hypervisor{Technology: technology}}, nil
	}
	func() {
		defer func() { _ = recover() }()
		_ = host.Rename(ctx, "dev", "build")
	}()
	if got := names(t, technology); !slices.Contains(got, "build") {
		t.Fatalf("guests = %v; want the guest renamed before the engine ended", got)
	}
	next := owned(technology, shelf)
	next.Carries = []record.Carry{record.Keyed(history)}
	fleet, err := next.Machines(ctx)
	if err != nil || len(fleet) != 2 || fleet[0].Name != "dev" {
		t.Fatalf("the fleet of the next engine = %+v, %v; want dev back, then lab", fleet, err)
	}
	if got := names(t, technology); slices.Contains(got, "build") {
		t.Errorf("guests = %v; want build renamed back to dev", got)
	}
}

func ask(ctx context.Context, fleet machine.Fleet, in contract.EditInput) (contract.Machine, error) {
	router := &call.Router{}
	router.List(fleet.Calls...)
	return call.Ask(ctx, router, contract.Edit, in)
}

// invariant: `machines edit --name` reads the name before the host is asked anything: a name that is no name, or This
// Mac, changes nothing; a rename and a resize asked together resize first, then rename.
func TestAnEditRenamesAStoppedMachine(t *testing.T) {
	ctx := context.Background()
	host := fake.New(domain.Machine{Name: "dev", State: domain.Stopped, Disk: 50}, domain.Machine{Name: "lab", State: domain.Running})
	fleet := machine.Over(host, nil)
	for _, refused := range []struct {
		in   contract.EditInput
		mode failure.Mode
	}{
		{contract.EditInput{Machine: "dev", Name: "Not A Name", Disk: "60G"}, contract.BadName},
		{contract.EditInput{Machine: "dev", Name: "This Mac"}, contract.BadName},
		{contract.EditInput{Machine: "lab", Name: "build"}, contract.Running},
		{contract.EditInput{Machine: "dev", Name: "lab"}, contract.Taken},
	} {
		_, err := ask(ctx, fleet, refused.in)
		var said *failure.Error
		if !errors.As(err, &said) || said.Mode.Code != refused.mode.Code {
			t.Errorf("edit %+v = %v; want %s", refused.in, err, refused.mode.Code)
		}
	}
	renamed, err := ask(ctx, fleet, contract.EditInput{Machine: "dev", Name: "build", Disk: "60G"})
	if err != nil || renamed.Name != "build" || renamed.Disk != 60 {
		t.Fatalf("edit = %+v, %v; want build of 60G", renamed, err)
	}
	listed, _ := host.Machines(ctx)
	if len(listed) != 2 || listed[0].Name != "build" || listed[0].Disk != 60 {
		t.Errorf("the fleet = %+v; want build of 60G, then lab", listed)
	}
}
