package contracttest

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/application/gateway"
	"spwn.sh/core/machine/hypervisor/internal/domain"
)

// value: an adapter of the technology opened on the guests it is told, each there and running or stopped.
type Open func(t *testing.T, guests ...contract.Guest) gateway.Technology

// invariant: every adapter of the technology passes this half, the fake included, which licenses the fake to stand
// for it: what it lists, what it answers of a guest that leased nothing, how it stops, and what it says of a guest
// that is not there.
func Technology(t *testing.T, open Open) {
	ctx := context.Background()
	t.Run("the guests are listed sorted, each running or not", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "zeta", Running: true}, contract.Guest{Name: "alpha"})
		guests, err := technology.Guests(ctx)
		want := []contract.Guest{{Name: "alpha"}, {Name: "zeta", Running: true}}
		if err != nil || !slices.Equal(guests, want) {
			t.Fatalf("Guests = %v, %v; want %v", guests, err, want)
		}
	})
	t.Run("no guest is no guest listed", func(t *testing.T) {
		guests, err := open(t).Guests(ctx)
		if err != nil || len(guests) != 0 {
			t.Fatalf("Guests = %v, %v; want none", guests, err)
		}
	})
	t.Run("a running guest that leased nothing has no address, on either network", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "dev", Running: true})
		for _, network := range []contract.Network{contract.Behind, contract.Bridged} {
			if address, err := technology.Address(ctx, "dev", network, time.Second); err != nil || address != "" {
				t.Fatalf("Address(%d) = %q, %v; want none", network, address, err)
			}
		}
	})
	t.Run("a stop ends the run, as the guests say after it", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "dev", Running: true})
		if err := technology.Stop(ctx, "dev"); err != nil {
			t.Fatalf("Stop = %v", err)
		}
		guests, err := technology.Guests(ctx)
		if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "dev"}}) {
			t.Fatalf("Guests after the stop = %v, %v; want dev stopped", guests, err)
		}
	})
	t.Run("a bridged boot without the proof of this guest's lockdown is refused and boots nothing", func(t *testing.T) {
		other, _ := domain.Proved("other", 1, contract.Marker{Read: true})
		for name, proof := range map[string]domain.Proof{"no proof": {}, "another guest's proof": other} {
			technology := open(t, contract.Guest{Name: "dev"})
			err := technology.Bridge(ctx, "dev", "en0", proof, nil)
			var said *failure.Error
			if !errors.As(err, &said) || said.Mode.Code != contract.Unlocked.Code {
				t.Errorf("Bridge with %s = %v; want %s", name, err, contract.Unlocked.Code)
			}
			guests, err := technology.Guests(ctx)
			if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "dev"}}) {
				t.Errorf("Guests after a Bridge with %s = %v, %v; want dev stopped", name, guests, err)
			}
		}
	})
	t.Run("a stopped guest deleted is no longer listed", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "dev"}, contract.Guest{Name: "lab"})
		if err := technology.Delete(ctx, "dev"); err != nil {
			t.Fatalf("Delete = %v", err)
		}
		guests, err := technology.Guests(ctx)
		if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "lab"}}) {
			t.Fatalf("Guests after the delete = %v, %v; want lab alone", guests, err)
		}
	})
	t.Run("a running guest is not deleted, and still runs", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "dev", Running: true})
		if err := technology.Delete(ctx, "dev"); !is(err, contract.Running) {
			t.Fatalf("Delete of a running guest = %v; want %s", err, contract.Running.Code)
		}
		guests, err := technology.Guests(ctx)
		if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "dev", Running: true}}) {
			t.Fatalf("Guests after the refused delete = %v, %v; want dev running", guests, err)
		}
	})
	t.Run("a stopped guest renamed is listed under its new name alone", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "dev"}, contract.Guest{Name: "lab"})
		if err := technology.Rename(ctx, "dev", "build"); err != nil {
			t.Fatalf("Rename = %v", err)
		}
		guests, err := technology.Guests(ctx)
		if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "build"}, {Name: "lab"}}) {
			t.Fatalf("Guests after the rename = %v, %v; want build and lab", guests, err)
		}
	})
	t.Run("a guest is renamed neither while it runs nor onto a name a guest holds", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "dev", Running: true}, contract.Guest{Name: "base"}, contract.Guest{Name: "lab"})
		if err := technology.Rename(ctx, "dev", "build"); !is(err, contract.Running) {
			t.Fatalf("Rename of a running guest = %v; want %s", err, contract.Running.Code)
		}
		if err := technology.Rename(ctx, "base", "lab"); !is(err, contract.Taken) {
			t.Fatalf("Rename onto a guest = %v; want %s", err, contract.Taken.Code)
		}
		guests, err := technology.Guests(ctx)
		if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "base"}, {Name: "dev", Running: true}, {Name: "lab"}}) {
			t.Fatalf("Guests after the refused renames = %v, %v; want base, dev running, and lab", guests, err)
		}
	})
	t.Run("a guest is made from no guest that is not there, and never over one that is", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "base"}, contract.Guest{Name: "dev"})
		if _, err := technology.Create(ctx, "lab", "gone"); !missing(err) {
			t.Fatalf("Create from a guest that is not there = %v; want %s", err, contract.Missing.Code)
		}
		if _, err := technology.Create(ctx, "dev", "base"); !is(err, contract.Taken) {
			t.Fatalf("Create over a guest = %v; want %s", err, contract.Taken.Code)
		}
		guests, err := technology.Guests(ctx)
		if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "base"}, {Name: "dev"}}) {
			t.Fatalf("Guests after the refused creates = %v, %v; want base and dev alone", guests, err)
		}
	})
	t.Run("an image of a registry not named by its digest is refused, and nothing is fetched", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "base"})
		for _, source := range []string{
			"ghcr.io/cirruslabs/macos-tahoe-base:latest",
			"ghcr.io/cirruslabs/macos-tahoe-base",
			"ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3",
			"ghcr.io/cirruslabs/macos-tahoe-base:latest@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd",
			"base",
			"--insecure",
		} {
			if _, err := technology.Fetch(ctx, "image", source); !is(err, contract.Unpinned) {
				t.Errorf("Fetch of %q = %v; want %s", source, err, contract.Unpinned.Code)
			}
		}
		guests, err := technology.Guests(ctx)
		if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "base"}}) {
			t.Fatalf("Guests after the refused fetches = %v, %v; want base alone", guests, err)
		}
	})
	t.Run("a command in a stopped guest is refused, never answered", func(t *testing.T) {
		technology := open(t, contract.Guest{Name: "dev"})
		if ran, err := technology.Exec(ctx, "dev", []string{"true"}); !is(err, contract.Halted) {
			t.Fatalf("Exec in a stopped guest = %v, %v; want %s", ran, err, contract.Halted.Code)
		}
	})
	t.Run("a guest that is not there is said missing, by every verb that names one", func(t *testing.T) {
		technology := open(t)
		proof, _ := domain.Proved("ghost", 1, contract.Marker{Read: true})
		_, address := technology.Address(ctx, "ghost", contract.Behind, time.Second)
		_, executed := technology.Exec(ctx, "ghost", []string{"true"})
		for verb, err := range map[string]error{
			"Boot":    technology.Boot(ctx, "ghost", nil),
			"Bridge":  technology.Bridge(ctx, "ghost", "en0", proof, nil),
			"Stop":    technology.Stop(ctx, "ghost"),
			"Delete":  technology.Delete(ctx, "ghost"),
			"Rename":  technology.Rename(ctx, "ghost", "spirit"),
			"Address": address,
			"Exec":    executed,
		} {
			if !missing(err) {
				t.Errorf("%s of a guest that is not there = %v; want %s", verb, err, contract.Missing.Code)
			}
		}
	})
}

// invariant: every adapter that boots passes this half: a stopped guest booted runs, behind the Mac or bridged. The
// real `tart` boots no guest in a proof of this tree; its half is a case of `specs/acceptance`.
func Boots(t *testing.T, open Open) {
	ctx := context.Background()
	proof, _ := domain.Proved("dev", 1, contract.Marker{Read: true})
	for name, boot := range map[string]func(gateway.Technology) error{
		"behind the Mac": func(technology gateway.Technology) error { return technology.Boot(ctx, "dev", nil) },
		"bridged":        func(technology gateway.Technology) error { return technology.Bridge(ctx, "dev", "en0", proof, nil) },
	} {
		t.Run("a stopped guest booted "+name+" runs", func(t *testing.T) {
			technology := open(t, contract.Guest{Name: "dev"})
			if err := boot(technology); err != nil {
				t.Fatalf("boot = %v", err)
			}
			guests, err := technology.Guests(ctx)
			if err != nil || !slices.Equal(guests, []contract.Guest{{Name: "dev", Running: true}}) {
				t.Fatalf("Guests = %v, %v; want dev running", guests, err)
			}
		})
	}
}

func missing(err error) bool {
	return is(err, contract.Missing)
}

func is(err error, mode failure.Mode) bool {
	var said *failure.Error
	return errors.As(err, &said) && said.Mode.Code == mode.Code
}
