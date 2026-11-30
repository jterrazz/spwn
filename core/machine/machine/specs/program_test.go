package specs_test

import (
	"context"
	"maps"
	"path"
	"slices"
	"strings"
	"testing"

	machine "spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/specs/fake"
	mac "spwn.sh/core/machine/machine/specs/replaced"
	"spwn.sh/specs/systems/released"
)

const (
	pin   = "SHA256:Zm9yLXRoZS1ndWVzdC1kZXYtb25seS10aGlzLXByaW50"
	other = "SHA256:YW5vdGhlci1tYWNoaW5lLWFuc3dlcnMtd2l0aC10aGlz"
	built = "0.2.0"
)

// value: one machine of this Mac, running the system named, made by the engine as made says, its guest answering
// under the print pinned for it, and a keeper of this build's program over them.
func kept(system string, made bool, guest *fake.Guest) (application.Keeper, *fake.Guests) {
	host := fake.New(domain.Machine{Name: "dev", State: domain.Running, System: system}, domain.Machine{Name: "off", State: domain.Stopped, System: system})
	guests := &fake.Guests{Pins: map[string]string{"dev": pin, "off": pin}, Of: map[string]*fake.Guest{"dev": guest, "off": guest}}
	keeper := application.Keeper{
		Machines: application.Machines{Host: host},
		Made:     func(context.Context, string) (bool, error) { return made, nil },
		Guests:   guests.Port(),
		Program:  application.Program{Bytes: fake.Built(built), Version: built},
	}
	return keeper, guests
}

func files(t *testing.T, guest *fake.Guest, want map[string][]byte) {
	t.Helper()
	if got := guest.Files(); !maps.EqualFunc(got, want, slices.Equal) {
		t.Errorf("the guest's home holds %q; want %q", got, want)
	}
}

// invariant: a machine whose program is of an older build is given this build's: the program before is kept beside
// it as the copy before, nothing is left staged, and the new program answered its version in its place.
func TestAMachineOnAnOlderProgramIsGivenThisBuildsAndKeepsTheOneBefore(t *testing.T) {
	for _, system := range []string{"linux", domain.MacOS} {
		t.Run(system, func(t *testing.T) {
			guest := fake.NewGuest(pin).Lay(domain.ProgramPath, fake.Built("0.1.0"))
			keeper, _ := kept(system, true, guest)
			got, err := keeper.Keep(context.Background(), "dev")
			if err != nil || got != (contract.Program{Machine: "dev", Version: built, Written: true}) {
				t.Fatalf("Keep = %+v, %v", got, err)
			}
			files(t, guest, map[string][]byte{domain.ProgramPath: fake.Built(built), domain.Before: fake.Built("0.1.0")})
			if !slices.ContainsFunc(guest.Asked(), func(words []string) bool { return slices.Equal(words, domain.Sum(system)) }) {
				t.Errorf("the copy was not summed by %v on %s: %v", domain.Sum(system), system, guest.Asked())
			}
		})
	}
}

// invariant: a machine that answers this build's version is left as it is: its program is asked its version, and
// nothing is written.
func TestAMachineOnThisBuildsProgramIsLeftAsItIs(t *testing.T) {
	guest := fake.NewGuest(pin).Lay(domain.ProgramPath, fake.Built(built))
	keeper, _ := kept("linux", true, guest)
	if got, err := keeper.Keep(context.Background(), "dev"); err != nil || got.Written {
		t.Fatalf("Keep = %+v, %v", got, err)
	}
	if asked := guest.Asked(); !slices.EqualFunc(asked, [][]string{domain.Hello()}, slices.Equal) {
		t.Errorf("the guest was asked %v; want its hello alone", asked)
	}
}

// invariant: a copy whose sum in the guest is not this build's is taken away before it replaces anything and is never
// run: a write cut midway, or a sum of other bytes, leaves the program before in its place and nothing staged.
func TestACopyWhoseSumDiffersIsTakenAwayAndReplacesNothing(t *testing.T) {
	for _, c := range []struct {
		name string
		bend func(*fake.Guest)
	}{
		{"a write cut midway", func(g *fake.Guest) { g.Cut = true }},
		{"a sum of other bytes", func(g *fake.Guest) { g.Lies = true }},
	} {
		t.Run(c.name, func(t *testing.T) {
			guest := fake.NewGuest(pin).Lay(domain.ProgramPath, fake.Built("0.1.0"))
			c.bend(guest)
			keeper, _ := kept("linux", true, guest)
			if _, err := keeper.Keep(context.Background(), "dev"); code(err) != string(contract.Unverified.Code) {
				t.Fatalf("Keep = %v; want %s", err, contract.Unverified.Code)
			}
			files(t, guest, map[string][]byte{domain.ProgramPath: fake.Built("0.1.0")})
			if ran := guest.Ran(); len(ran) != 1 {
				t.Errorf("the guest ran %v; want the program before asked once, the copy never", ran)
			}
			if slices.ContainsFunc(guest.Asked(), func(words []string) bool { return slices.Equal(words, domain.Swap()) }) {
				t.Error("a copy whose sum differs was put in the program's place")
			}
		})
	}
}

// invariant: a new program that does not answer this build's version in its place, by its status, its words or its
// silence, is taken away and the program before put back, which is then the one in place; a machine that had none is
// left with none.
func TestANewProgramThatDoesNotAnswerPutsTheOneBeforeBack(t *testing.T) {
	for _, c := range []struct {
		name  string
		bytes []byte
		mute  bool
		laid  bool
	}{
		{"bytes no program runs", []byte("garbage"), false, true},
		{"a program of another version", fake.Built("0.3.0"), false, true},
		{"a program that never answers", fake.Built(built), true, true},
		{"a machine that had no program", []byte("garbage"), false, false},
	} {
		t.Run(c.name, func(t *testing.T) {
			guest := fake.NewGuest(pin)
			want := map[string][]byte{}
			if c.laid {
				guest.Lay(domain.ProgramPath, fake.Built("0.1.0"))
				want[domain.ProgramPath] = fake.Built("0.1.0")
			}
			keeper, _ := kept("linux", true, guest)
			keeper.Program.Bytes = c.bytes
			if c.mute {
				guest.Mute = true
			}
			if _, err := keeper.Keep(context.Background(), "dev"); code(err) != string(contract.RolledBack.Code) {
				t.Fatalf("Keep = %v; want %s", err, contract.RolledBack.Code)
			}
			files(t, guest, want)
		})
	}
}

// invariant: a program before that cannot be put back is said as failed, never as rolled back, with the name it lies
// under; it is left there.
func TestAProgramBeforeThatCannotBePutBackSaysWhereItLies(t *testing.T) {
	guest := fake.NewGuest(pin).Lay(domain.ProgramPath, fake.Built("0.1.0"))
	guest.Breaks = map[string]bool{"back": true}
	keeper, _ := kept("linux", true, guest)
	keeper.Program.Bytes = []byte("garbage")
	_, err := keeper.Keep(context.Background(), "dev")
	if code(err) != string(contract.RollbackFailed.Code) || !strings.Contains(err.Error(), domain.Before) {
		t.Fatalf("Keep = %v; want %s naming %s", err, contract.RollbackFailed.Code, domain.Before)
	}
	files(t, guest, map[string][]byte{domain.ProgramPath: []byte("garbage"), domain.Before: fake.Built("0.1.0")})
}

// invariant: the copy before is refreshed only from a program in place that answered its version: after a put back
// that failed, the broken program left in place is replaced, never kept as the way back, so the good copy before is
// still the one a later failure puts back.
func TestAProgramThatAnsweredNoVersionNeverBecomesTheCopyBefore(t *testing.T) {
	for _, c := range []struct {
		name  string
		bytes []byte
		code  string
		want  map[string][]byte
	}{
		{"this build's put in", fake.Built(built), "", map[string][]byte{domain.ProgramPath: fake.Built(built), domain.Before: fake.Built("0.1.0")}},
		{"a broken one again, put back", []byte("garbage"), string(contract.RolledBack.Code), map[string][]byte{domain.ProgramPath: fake.Built("0.1.0")}},
	} {
		t.Run(c.name, func(t *testing.T) {
			guest := fake.NewGuest(pin).Lay(domain.ProgramPath, fake.Built("0.1.0"))
			guest.Breaks = map[string]bool{"back": true}
			keeper, _ := kept("linux", true, guest)
			keeper.Program.Bytes = []byte("garbage")
			if _, err := keeper.Keep(context.Background(), "dev"); code(err) != string(contract.RollbackFailed.Code) {
				t.Fatalf("the first Keep = %v; want %s", err, contract.RollbackFailed.Code)
			}
			guest.Breaks = nil
			keeper.Program.Bytes = c.bytes
			if _, err := keeper.Keep(context.Background(), "dev"); code(err) != c.code {
				t.Fatalf("the second Keep = %v; want %q", err, c.code)
			}
			files(t, guest, c.want)
		})
	}
}

// invariant: a caller that gives up while the new program is asked its version does not stop the put back: the program
// before is in its place again.
func TestTheProgramBeforeIsPutBackEvenWhenTheCallerGivesUp(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	guest := fake.NewGuest(pin).Lay(domain.ProgramPath, fake.Built("0.1.0"))
	guest.Leave = cancel
	keeper, _ := kept("linux", true, guest)
	if _, err := keeper.Keep(ctx, "dev"); code(err) != string(contract.RolledBack.Code) {
		t.Fatalf("Keep = %v; want %s", err, contract.RolledBack.Code)
	}
	files(t, guest, map[string][]byte{domain.ProgramPath: fake.Built("0.1.0")})
}

// invariant: the program is written only into a running machine this Mac's engine made and only over a dial its pinned
// host key answered: a machine with no record of Spwn's making is refused before its pin is read, one with no pin
// before it is dialed, a stopped one before either, and a guest that answers with another host key, as another
// machine would, is asked nothing.
func TestTheProgramReachesOnlyARunningMachineSpwnMadeUnderItsPinnedHostKey(t *testing.T) {
	for _, c := range []struct {
		name, machine        string
		made                 bool
		pins                 map[string]string
		print                string
		code                 string
		pinned, dialed, asks bool
	}{
		{"no record of Spwn's making", "dev", false, nil, pin, string(contract.NotMade.Code), false, false, false},
		{"stopped", "off", true, nil, pin, string(contract.NotRunning.Code), false, false, false},
		{"no pin", "dev", true, map[string]string{}, pin, string(contract.Unpinned.Code), true, false, false},
		{"another host key", "dev", true, nil, other, string(contract.Unreached.Code), true, true, false},
	} {
		t.Run(c.name, func(t *testing.T) {
			guest := fake.NewGuest(c.print).Lay(domain.ProgramPath, fake.Built("0.1.0"))
			keeper, guests := kept("linux", c.made, guest)
			if c.pins != nil {
				guests.Pins = c.pins
			}
			if _, err := keeper.Keep(context.Background(), c.machine); code(err) != c.code {
				t.Fatalf("Keep = %v; want %s", err, c.code)
			}
			pinned, dialed := guests.Reached()
			if (len(pinned) > 0) != c.pinned || (len(dialed) > 0) != c.dialed || (len(guest.Asked()) > 0) != c.asks {
				t.Errorf("pins read %v, dials %v, asked %v", pinned, dialed, guest.Asked())
			}
			files(t, guest, map[string][]byte{domain.ProgramPath: fake.Built("0.1.0")})
		})
	}
}

// invariant: nothing reaches a machine of the released Spwn: in a home that holds its whole tree, its machine running
// and a pin of its own for it, the fleet of the released Spwn refuses to write the program there before any pin is
// read, and so does the engine's own fleet, where a guest of the folder with no record of Spwn's making is no machine.
func TestNothingReachesAMachineOfTheReleasedSpwn(t *testing.T) {
	var name, print string
	for file, content := range released.Tree {
		if dir, leaf := path.Split(file); dir == ".local/state/"+released.Leaf+"/known_hosts/" {
			name, print = leaf, strings.Fields(content)[2]
		}
	}
	if _, there := released.Tree[path.Join(".local/share", released.Leaf, "vms", name, "config.json")]; name == "" || !there {
		t.Fatalf("the released tree holds no machine with a pin: %v", released.Tree)
	}
	guest := fake.NewGuest(print).Lay(domain.ProgramPath, fake.Built("0.1.0"))
	guests := &fake.Guests{Pins: map[string]string{name: print}, Of: map[string]*fake.Guest{name: guest}}
	world := &mac.Released{Agent: true, Listed: []mac.Listed{{Name: name, State: "running"}}}
	program := machine.Program{Bytes: fake.Built(built), Version: built}
	if _, err := machine.Replaced(world.Runner(), world.Installs(), mac.Home, mac.Variable, nil, false, false).Keep(context.Background(), name, guests.Port(), program); code(err) != string(contract.NotMade.Code) {
		t.Errorf("the released Spwn's machine: %v; want %s", err, contract.NotMade.Code)
	}
	if _, err := machine.Over(fake.New(domain.Machine{Name: name, State: domain.Running, System: "linux"}), nil).Keep(context.Background(), name, guests.Port(), program); code(err) != string(contract.NotMade.Code) {
		t.Errorf("a fleet that holds no record: %v; want %s", err, contract.NotMade.Code)
	}
	pinned, dialed := guests.Reached()
	if len(pinned) > 0 || len(dialed) > 0 || len(guest.Asked()) > 0 {
		t.Errorf("the released Spwn's machine was reached: pins %v, dials %v, asked %v", pinned, dialed, guest.Asked())
	}
	files(t, guest, map[string][]byte{domain.ProgramPath: fake.Built("0.1.0")})
}
