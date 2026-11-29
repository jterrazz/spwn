package portstest

import (
	"context"
	"slices"
	"testing"

	"spwn.sh/spaces/machine/machines/internal/application/ports"
	"spwn.sh/spaces/machine/machines/internal/domain"
)

// invariant: every adapter of Host passes this suite, the fake included: it is what licenses the fake to stand for
// the real one in every other proof. open answers a host that holds exactly the machines it is given.
func Host(t *testing.T, open func(t *testing.T, fleet ...domain.Machine) ports.Host) {
	ctx := context.Background()
	dev, lab := domain.Machine{Name: "dev", State: domain.Stopped}, domain.Machine{Name: "lab", State: domain.Running}

	t.Run("the fleet is answered in the order of the names", func(t *testing.T) {
		fleet, err := open(t, lab, dev).Machines(ctx)
		if err != nil || !slices.Equal(fleet, []domain.Machine{dev, lab}) {
			t.Errorf("got %+v, %v", fleet, err)
		}
	})
	t.Run("a host with no machine answers an empty fleet", func(t *testing.T) {
		if fleet, err := open(t).Machines(ctx); err != nil || len(fleet) != 0 {
			t.Errorf("got %+v, %v", fleet, err)
		}
	})
	t.Run("a started machine is running when Start returns", func(t *testing.T) {
		host := open(t, dev, lab)
		if err := host.Start(ctx, "dev"); err != nil {
			t.Fatal(err)
		}
		if fleet, _ := host.Machines(ctx); !slices.Equal(fleet, []domain.Machine{{Name: "dev", State: domain.Running}, lab}) {
			t.Errorf("got %+v", fleet)
		}
	})
	t.Run("a deleted machine leaves the fleet", func(t *testing.T) {
		host := open(t, dev, lab)
		if err := host.Delete(ctx, "lab"); err != nil {
			t.Fatal(err)
		}
		if fleet, _ := host.Machines(ctx); !slices.Equal(fleet, []domain.Machine{dev}) {
			t.Errorf("got %+v", fleet)
		}
	})
	t.Run("a watch ends when its context is done", func(t *testing.T) {
		done, cancel := context.WithCancel(ctx)
		cancel()
		if err := open(t, dev).Watch(done, func() {}); err != nil {
			t.Errorf("got %v", err)
		}
	})
}
