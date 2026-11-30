package specs_test

import (
	"context"
	"errors"
	"reflect"
	"slices"
	"testing"
	"time"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/own"
	"spwn.sh/core/machine/machine/specs/gatewaytest"
)

var made = time.Date(2026, 11, 30, 9, 0, 0, 0, time.UTC)

// value: the engine's own machines over a fake hypervisor that holds the image of the suite and a guest for each
// machine, and a memory that keeps a record of each: the machines Spwn made.
func owned(technology *hypervisorfake.Technology, shelf *record.Process) *own.Host {
	return &own.Host{
		Open: func(context.Context) (guests.Hypervisor, error) {
			return hypervisorfake.Hypervisor{Technology: technology}, nil
		},
		Book:  record.Open(own.Store, own.Document, shelf),
		Clock: func() time.Time { return made },
		Grace: 50 * time.Millisecond,
		Look:  time.Millisecond,
		Root:  sudoer,
		Boot:  50 * time.Millisecond,
		Shelf: shelf,
	}
}

// value: the port of root in a guest as a proof stands it: each admin step is its program and words behind the word
// `as-root`, over the guest's own run; a guest Spwn did not make is refused.
func sudoer(name string, made bool, run func(context.Context, []string) (system.Ran, error)) system.RootPort {
	return rooted{name, made, run}
}

type rooted struct {
	name string
	made bool
	run  func(context.Context, []string) (system.Ran, error)
}

func (r rooted) Authorize(context.Context, []system.Admin) (system.Authorized, error) {
	if !r.made {
		return nil, system.NotMade.Of(r.name)
	}
	return r, nil
}

func (r rooted) Run(ctx context.Context, command system.Command) (system.Ran, error) {
	return r.run(ctx, append([]string{"as-root", command.Program}, command.Args...))
}

func (rooted) End(context.Context) error { return nil }

func keep(t *testing.T, shelf *record.Process, name, system string) {
	t.Helper()
	document, err := own.Written(own.Record{Name: name, Image: gatewaytest.Image, System: system, Made: made.Format(time.RFC3339)})
	if err != nil {
		t.Fatal(err)
	}
	shelf.Plant(own.Store.Name, name, document)
}

func TestTheEnginesOwnMachinesAreAHost(t *testing.T) {
	gatewaytest.Host(t, func(t *testing.T, fleet ...domain.Machine) gateway.Host {
		laid := []guests.Guest{{Name: gatewaytest.Image, Disk: gatewaytest.ImageDisk}}
		shelf := record.InProcess()
		for _, machine := range fleet {
			laid = append(laid, guests.Guest{Name: machine.Name, Running: machine.State == domain.Running})
			keep(t, shelf, machine.Name, "linux")
		}
		return owned(hypervisorfake.New(laid...).Answers("sh", guests.Ran{Output: "up\n", Exit: 3}), shelf)
	})
}

func code(err error) string {
	var known *failure.Error
	if errors.As(err, &known) {
		return string(known.Mode.Code)
	}
	return ""
}

// invariant: a guest of the engine's folder with no record was made by hand, not by Spwn: it is never listed, and so
// never started, stopped or deleted here; its guest is left as it was.
func TestAMachineMadeByHandIsNeverOneSpwnMade(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "dev"}, guests.Guest{Name: "byhand", Running: true})
	shelf := record.InProcess()
	keep(t, shelf, "dev", "linux")
	host := owned(technology, shelf)
	fleet, err := host.Machines(ctx)
	if err != nil || !slices.Equal(fleet, []domain.Machine{{Name: "dev", State: domain.Stopped, System: "linux"}}) {
		t.Fatalf("Machines = %+v, %v; want dev alone", fleet, err)
	}
	if err := host.Delete(ctx, "byhand"); code(err) != string(contract.NoMachine.Code) {
		t.Errorf("Delete of a guest made by hand = %v; want %s", err, contract.NoMachine.Code)
	}
	if spwns, err := host.Made(ctx, "byhand"); spwns || err != nil {
		t.Errorf("Made(byhand) = %v, %v; want false", spwns, err)
	}
	if asked := technology.Asked(); len(asked) != 0 {
		t.Errorf("the hypervisor was asked %v; want nothing of a guest made by hand", asked)
	}
}

// invariant: a machine made by the engine is known as made by Spwn from the moment it is made: its record is in the
// engine's memory, with the system the hypervisor read, and a make that fails leaves no record.
func TestAMachineTheEngineMadeIsRecordedAsSpwns(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "sequoia"}).Mac("sequoia")
	shelf := record.InProcess()
	host := owned(technology, shelf)
	if err := host.Create(ctx, domain.Order{Name: "dev", Image: "sequoia"}); err != nil {
		t.Fatal(err)
	}
	if spwns, err := host.Made(ctx, "dev"); !spwns || err != nil {
		t.Errorf("Made(dev) = %v, %v; want true", spwns, err)
	}
	kept, found, err := host.Book.Get(ctx, "dev")
	if want := (own.Record{Name: "dev", Image: "sequoia", System: "macos", Made: "2026-11-30T09:00:00Z"}); !found || err != nil || !reflect.DeepEqual(kept, want) {
		t.Errorf("the record = %+v, %v, %v; want %+v", kept, found, err, want)
	}
	if err := host.Create(ctx, domain.Order{Name: "lab", Image: "gone"}); code(err) != string(contract.NoImage.Code) {
		t.Errorf("Create from an image that is not there = %v; want %s", err, contract.NoImage.Code)
	}
	if spwns, err := host.Made(ctx, "lab"); spwns || err != nil {
		t.Errorf("Made(lab) after a failed make = %v, %v; want no record", spwns, err)
	}
}

// invariant: a guest another brick makes, a build's, is Spwn's by the same record from before it is made until that
// brick takes it back; a name a guest made by hand or a record holds is never marked over, and nothing is asked of
// the hypervisor but its guests.
func TestAGuestABuildMakesIsSpwnsByItsRecordUntilTakenBack(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "byhand"})
	shelf := record.InProcess()
	host := owned(technology, shelf)
	if err := host.Mark(ctx, "build-dev", "ghcr.io/cirruslabs/ubuntu@sha256:2222"); err != nil {
		t.Fatal(err)
	}
	if spwns, err := host.Made(ctx, "build-dev"); !spwns || err != nil {
		t.Fatalf("Made(build-dev) = %v, %v; want true while it is marked", spwns, err)
	}
	for _, name := range []string{"build-dev", "byhand"} {
		if err := host.Mark(ctx, name, "base"); code(err) != string(contract.Taken.Code) {
			t.Errorf("Mark(%s) over a name held = %v; want %s", name, err, contract.Taken.Code)
		}
	}
	if spwns, _ := host.Made(ctx, "byhand"); spwns {
		t.Error("a guest made by hand was marked Spwn's")
	}
	if err := host.Unmark(ctx, "build-dev"); err != nil {
		t.Fatal(err)
	}
	if spwns, err := host.Made(ctx, "build-dev"); spwns || err != nil {
		t.Errorf("Made(build-dev) after it was taken back = %v, %v; want false", spwns, err)
	}
	if asked := technology.Asked(); len(asked) != 0 {
		t.Errorf("the hypervisor was asked %v; want nothing", asked)
	}
}

// invariant: a record whose machine was not read yet counts as one running macOS, so a make cut short never opens
// room for a third.
func TestAMachineOfAnUnreadSystemCountsAsMacOS(t *testing.T) {
	technology := hypervisorfake.New(guests.Guest{Name: "dev"})
	shelf := record.InProcess()
	keep(t, shelf, "dev", "unread")
	fleet, err := owned(technology, shelf).Machines(context.Background())
	if err != nil || len(fleet) != 1 || fleet[0].System != domain.MacOS {
		t.Fatalf("Machines = %+v, %v; want dev counted as macOS", fleet, err)
	}
}
