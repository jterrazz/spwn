package gatewaytest

import (
	"context"
	"errors"
	"slices"
	"testing"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
)

// invariant: every adapter of Host passes this suite, the fake included: it is what licenses the fake to stand for
// the real one in every other proof. open answers a host that holds exactly the machines it is given.
func Host(t *testing.T, open func(t *testing.T, fleet ...domain.Machine) gateway.Host) {
	Reads(t, open)
	ctx := context.Background()
	dev, lab := domain.Machine{Name: "dev", State: domain.Stopped}, domain.Machine{Name: "lab", State: domain.Running}
	t.Run("a started machine is running when Start returns", func(t *testing.T) {
		host := open(t, dev, lab)
		if err := host.Start(ctx, "dev"); err != nil {
			t.Fatal(err)
		}
		if fleet, _ := host.Machines(ctx); !slices.Equal(seen(fleet), []domain.Machine{{Name: "dev", State: domain.Running}, lab}) {
			t.Errorf("got %+v", fleet)
		}
	})
	t.Run("a stopped machine is stopped when Stop returns, and stays in the fleet", func(t *testing.T) {
		host := open(t, dev, lab)
		if err := host.Stop(ctx, "lab"); err != nil {
			t.Fatal(err)
		}
		if fleet, _ := host.Machines(ctx); !slices.Equal(seen(fleet), []domain.Machine{dev, {Name: "lab", State: domain.Stopped}}) {
			t.Errorf("got %+v", fleet)
		}
	})
	t.Run("a deleted machine leaves the fleet, and a running one is refused and stays", func(t *testing.T) {
		host := open(t, dev, lab)
		if err := host.Delete(ctx, "dev"); err != nil {
			t.Fatal(err)
		}
		if err := host.Delete(ctx, "lab"); !is(err, contract.Running) {
			t.Fatalf("Delete of a running machine = %v; want %s", err, contract.Running.Code)
		}
		if fleet, _ := host.Machines(ctx); !slices.Equal(seen(fleet), []domain.Machine{lab}) {
			t.Errorf("got %+v", fleet)
		}
	})
	t.Run("a machine made is in the fleet, stopped, and none is made over a name the fleet holds", func(t *testing.T) {
		host := open(t, dev, lab)
		if err := host.Create(ctx, domain.Order{Name: "new", Image: Image}); err != nil {
			t.Fatal(err)
		}
		if err := host.Create(ctx, domain.Order{Name: "dev", Image: Image}); !is(err, contract.Taken) {
			t.Fatalf("Create over dev = %v; want %s", err, contract.Taken.Code)
		}
		if fleet, _ := host.Machines(ctx); !slices.Equal(seen(fleet), []domain.Machine{dev, lab, {Name: "new", State: domain.Stopped}}) {
			t.Errorf("got %+v", fleet)
		}
	})
	t.Run("a throwaway is listed as one, and a disk asked under the image's is refused and makes nothing", func(t *testing.T) {
		host := open(t, dev)
		if err := host.Create(ctx, domain.Order{Name: "tmp", Image: Image, Ephemeral: true}); err != nil {
			t.Fatal(err)
		}
		if err := host.Create(ctx, domain.Order{Name: "tiny", Image: Image, Size: domain.Size{Disk: 1}}); !is(err, contract.SmallDisk) {
			t.Fatalf("Create of a disk of 1G = %v; want %s", err, contract.SmallDisk.Code)
		}
		fleet, _ := host.Machines(ctx)
		if len(fleet) != 2 || fleet[1].Name != "tmp" || !fleet[1].Ephemeral || fleet[1].Disk != ImageDisk || fleet[0].Ephemeral {
			t.Errorf("got %+v; want dev kept, then tmp a throwaway of the image's disk", fleet)
		}
	})
	t.Run("a stopped machine is resized, a running one refused", func(t *testing.T) {
		host := open(t, dev, lab)
		if err := host.Resize(ctx, "lab", domain.Size{Disk: ImageDisk + 10}); !is(err, contract.Running) {
			t.Fatalf("Resize of a running machine = %v; want %s", err, contract.Running.Code)
		}
		if err := host.Resize(ctx, "dev", domain.Size{Disk: ImageDisk + 10}); err != nil {
			t.Fatal(err)
		}
		if fleet, _ := host.Machines(ctx); fleet[0].Disk != ImageDisk+10 {
			t.Errorf("got %+v; want dev of %dG", fleet, ImageDisk+10)
		}
	})
	t.Run("a stopped machine renamed is in the fleet by its new name alone; a running one, or a name taken, is refused", func(t *testing.T) {
		host := open(t, dev, lab, domain.Machine{Name: "old", State: domain.Stopped})
		if err := host.Rename(ctx, "lab", "build"); !is(err, contract.Running) {
			t.Fatalf("Rename of a running machine = %v; want %s", err, contract.Running.Code)
		}
		if err := host.Rename(ctx, "dev", "old"); !is(err, contract.Taken) {
			t.Fatalf("Rename onto old = %v; want %s", err, contract.Taken.Code)
		}
		if err := host.Rename(ctx, "dev", "build"); err != nil {
			t.Fatal(err)
		}
		want := []domain.Machine{{Name: "build", State: domain.Stopped}, lab, {Name: "old", State: domain.Stopped}}
		if fleet, _ := host.Machines(ctx); !slices.Equal(seen(fleet), want) {
			t.Errorf("got %+v; want %+v", fleet, want)
		}
	})
}

// value: the disk of the image of the suite, in gigabytes, and of every machine the suite lays.
const ImageDisk = 50

// value: the image every host of the suite holds, which a machine is made from.
const Image = "base"

// value: the fleet as the suite compares it: names and states, whatever system a host knows of each.
func seen(fleet []domain.Machine) []domain.Machine {
	compared := make([]domain.Machine, len(fleet))
	for i, machine := range fleet {
		compared[i] = domain.Machine{Name: machine.Name, State: machine.State}
	}
	return compared
}

func is(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}

// invariant: every adapter of Host passes the half of the suite that only reads, the adapter that never acts
// included: the fleet, a watch, a command run.
func Reads(t *testing.T, open func(t *testing.T, fleet ...domain.Machine) gateway.Host) {
	ctx := context.Background()
	dev, lab := domain.Machine{Name: "dev", State: domain.Stopped}, domain.Machine{Name: "lab", State: domain.Running}

	t.Run("the fleet is answered in the order of the names", func(t *testing.T) {
		fleet, err := open(t, lab, dev).Machines(ctx)
		if err != nil || !slices.Equal(seen(fleet), []domain.Machine{dev, lab}) {
			t.Errorf("got %+v, %v", fleet, err)
		}
	})
	t.Run("a host with no machine answers an empty fleet", func(t *testing.T) {
		if fleet, err := open(t).Machines(ctx); err != nil || len(fleet) != 0 {
			t.Errorf("got %+v, %v", fleet, err)
		}
	})
	t.Run("a watch ends when its context is done", func(t *testing.T) {
		done, cancel := context.WithCancel(ctx)
		cancel()
		if err := open(t, dev).Watch(done, func() {}); err != nil {
			t.Errorf("got %v", err)
		}
	})
	t.Run("a command that ran and failed is an answer, with its exit status", func(t *testing.T) {
		output, exit, err := open(t, lab).Run(ctx, "lab", []string{"sh", "-c", "echo up; exit 3"})
		if err != nil || output != "up\n" || exit != 3 {
			t.Errorf("got %q, %d, %v", output, exit, err)
		}
	})
}
