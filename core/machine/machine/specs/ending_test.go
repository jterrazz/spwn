package specs_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: what a guest answers through its dial when it is stopped: its poweroff line, then the question of whether
// it is going down. A dial dropped is an error; going says the guest ends its run itself once it answered.
type dial struct {
	poweroff, down guests.Ran
	dropPoweroff   bool
	dropDown       bool
	going          bool
}

// value: a running machine of that system, the engine's own, whose guest answers its dial as told, and the lines it
// was sent.
func dialed(t *testing.T, system string, said dial) (*hypervisorfake.Technology, *[]string, error) {
	t.Helper()
	technology := hypervisorfake.New(guests.Guest{Name: "dev", Running: true})
	var sent []string
	technology.Inside = func(name string, command []string) (guests.Ran, error) {
		line := strings.Join(command, " ")
		sent = append(sent, line)
		if strings.Contains(line, "is-system-running") {
			if said.going {
				defer technology.Halt(name)
			}
			if said.dropDown {
				return guests.Ran{}, errors.New("the dial dropped")
			}
			return said.down, nil
		}
		if said.going && said.poweroff.Exit == 0 {
			technology.Halt(name)
		}
		if said.dropPoweroff {
			return guests.Ran{}, errors.New("the dial dropped")
		}
		return said.poweroff, nil
	}
	shelf := record.InProcess()
	keep(t, shelf, "dev", system)
	return technology, &sent, owned(technology, shelf).Stop(context.Background(), "dev")
}

func hardStops(technology *hypervisorfake.Technology) bool {
	return slices.Contains(technology.Asked(), "stop dev")
}

// invariant: a machine is stopped by its own shutdown through its dial, and the hypervisor's hard stop comes only when
// the guest never answered, refused while not going down, or outlived its grace.
func TestAMachineIsStoppedByItsOwnShutdownBeforeTheHardStop(t *testing.T) {
	for _, c := range []struct {
		name   string
		system string
		said   dial
		hard   bool
		lines  int
	}{
		{"a macOS machine is powered off by macOS's own shutdown", "macos", dial{going: true}, false, 1},
		{"a Linux machine is powered off by systemd", "linux", dial{going: true}, false, 1},
		{"a poweroff the guest refuses goes straight to the hard stop", "macos", dial{poweroff: guests.Ran{Exit: 1}}, true, 1},
		{"a Linux guest that refuses and is not going down goes to the hard stop", "linux", dial{poweroff: guests.Ran{Exit: 1}, down: guests.Ran{Exit: 1}}, true, 2},
		{"a dial that drops after a refused line goes to the hard stop", "linux", dial{poweroff: guests.Ran{Output: "Failed to power off", Exit: 1}, dropPoweroff: true}, true, 1},
		{"a dial that drops before any answer goes to the hard stop", "linux", dial{dropPoweroff: true}, true, 1},
		{"a Linux guest already going down that refuses its poweroff is left to its own shutdown", "linux", dial{poweroff: guests.Ran{Exit: 1}, going: true}, false, 2},
		{"a Linux guest that refuses then drops the dial is left to its own shutdown", "linux", dial{poweroff: guests.Ran{Exit: 1}, dropDown: true, going: true}, false, 2},
		{"a guest that took its poweroff and outlives its grace is stopped hard", "linux", dial{}, true, 1},
	} {
		t.Run(c.name, func(t *testing.T) {
			technology, sent, err := dialed(t, c.system, c.said)
			if err != nil {
				t.Fatal(err)
			}
			if hardStops(technology) != c.hard {
				t.Errorf("asked %v; want a hard stop: %v", technology.Asked(), c.hard)
			}
			if len(*sent) != c.lines {
				t.Errorf("sent %q; want %d lines", *sent, c.lines)
			}
			if len(*sent) > 0 && strings.Contains((*sent)[0], "shutdown") != (c.system == "macos") {
				t.Errorf("the poweroff line %q is not the one of %s", (*sent)[0], c.system)
			}
			if technology.Where("dev") != "" {
				t.Errorf("dev still runs")
			}
		})
	}
}

// invariant: a guest with no record of Spwn's making is handed no root: its poweroff line is never sent, and the stop
// is the hypervisor's own.
func TestAGuestWithNoRecordOfSpwnsMakingIsHandedNoRoot(t *testing.T) {
	technology := hypervisorfake.New(guests.Guest{Name: "dev", Running: true})
	var sent []string
	technology.Inside = func(_ string, command []string) (guests.Ran, error) {
		sent = append(sent, strings.Join(command, " "))
		return guests.Ran{}, nil
	}
	if err := owned(technology, record.InProcess()).Stop(context.Background(), "dev"); err != nil {
		t.Fatal(err)
	}
	if len(sent) != 0 {
		t.Errorf("sent %q to a guest Spwn never made; want nothing", sent)
	}
	if !hardStops(technology) {
		t.Errorf("asked %v; want the hypervisor's hard stop", technology.Asked())
	}
}

// invariant: a machine shows the size of its disk; a disk asked under its image's is refused and leaves nothing; a
// machine running macOS is given 256G at least.
func TestADiskIsShownAndNeverShrinks(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "noble", Disk: 50}, guests.Guest{Name: "sequoia", Disk: 100}).Mac("sequoia")
	host := owned(technology, record.InProcess())
	if err := host.Create(ctx, domain.Order{Name: "small", Image: "noble", Size: domain.Size{Disk: 20}}); code(err) != string(contract.SmallDisk.Code) {
		t.Errorf("a disk of 20G from an image of 50G = %v; want %s", err, contract.SmallDisk.Code)
	}
	if err := host.Create(ctx, domain.Order{Name: "mac", Image: "sequoia", Size: domain.Size{Disk: 200}}); code(err) != string(contract.SmallDisk.Code) {
		t.Errorf("a macOS disk of 200G = %v; want %s", err, contract.SmallDisk.Code)
	}
	if err := host.Create(ctx, domain.Order{Name: "build", Image: "sequoia"}); err != nil {
		t.Fatal(err)
	}
	if err := host.Create(ctx, domain.Order{Name: "tmp", Image: "noble", Size: domain.Size{Disk: 80}, Ephemeral: true}); err != nil {
		t.Fatal(err)
	}
	fleet, err := host.Machines(ctx)
	want := []domain.Machine{
		{Name: "build", State: domain.Stopped, System: domain.MacOS, Disk: domain.MacDisk},
		{Name: "tmp", State: domain.Stopped, System: "linux", Disk: 80, Ephemeral: true},
	}
	if err != nil || !slices.Equal(fleet, want) {
		t.Errorf("Machines = %+v, %v; want %+v, and nothing of the refused makes", fleet, err, want)
	}
	for _, guest := range must(technology.Guests(ctx)) {
		if guest.Name == "mac" || guest.Name == "small" {
			t.Errorf("the refused make of %s left its guest", guest.Name)
		}
	}
}

// invariant: row 21: a guest made by hand under a name a delete left is never taken for the machine deleted.
func TestAGuestMadeByHandOntoANameADeleteLeftIsNoMachine(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "noble", Disk: 50})
	host := owned(technology, record.InProcess())
	if err := host.Create(ctx, domain.Order{Name: "dev", Image: "noble"}); err != nil {
		t.Fatal(err)
	}
	if err := host.Delete(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	if _, err := technology.Create(ctx, "dev", "noble"); err != nil {
		t.Fatal(err)
	}
	if fleet, err := host.Machines(ctx); err != nil || len(fleet) != 0 {
		t.Errorf("Machines = %+v, %v; want none: the guest was made by hand", fleet, err)
	}
	if spwns, _ := host.Made(ctx, "dev"); spwns {
		t.Errorf("Made(dev) = true; want false")
	}
}

func must[V any](v V, err error) V {
	if err != nil {
		panic(err)
	}
	return v
}
