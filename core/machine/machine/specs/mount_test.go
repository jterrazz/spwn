package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/contracttest"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/own"
	"spwn.sh/core/machine/machine/specs/fake"
)

// value: a home whose door reaches its folders as the fake does, except the ones named as links, which it refuses as
// the real door refuses a link on the way.
type linked struct {
	*systemfake.Files
	links []string
}

func (l *linked) List(ctx context.Context, folder string) ([]string, error) {
	if slices.Contains(l.links, folder) {
		return nil, system.Link.Of(folder)
	}
	return l.Files.List(ctx, folder)
}

func (l *linked) Identity(ctx context.Context, folder string) (system.Identity, error) {
	if slices.Contains(l.links, folder) {
		return system.Identity{}, system.Link.Of(folder)
	}
	return l.Files.Identity(ctx, folder)
}

// value: a home whose door reads one folder as another folder from its nth read on, as a folder swapped between the
// read before a boot and the hypervisor's own opening of its path reads once the run started.
type swapped struct {
	*systemfake.Files
	folder      string
	reads, from int
}

func (s *swapped) Identity(ctx context.Context, folder string) (system.Identity, error) {
	read, err := s.Files.Identity(ctx, folder)
	if folder == s.folder {
		s.reads++
		if s.reads >= s.from {
			read.Device++
		}
	}
	return read, err
}

// invariant: the hypervisor opens a shared folder by its path, after the door read it; so once the run started, a
// folder that is no longer the one read, by its device and its number, stops the machine hard, and the start is
// refused as `machine.bad-mount`. A folder still the one read leaves the machine running.
func TestAFolderSwappedBetweenItsReadAndTheBootStopsTheMachine(t *testing.T) {
	ctx := context.Background()
	files := &swapped{Files: systemfake.NewFiles(), folder: "code/app", from: 3}
	files.Folder("code/app")
	technology := hypervisorfake.New(guests.Guest{Name: "base"})
	host := owned(technology, record.InProcess())
	home := t.TempDir()
	host.Home, host.Unshared = housed(home, files), machine.Unshared
	if err := host.Create(ctx, domain.Order{Name: "dev", Image: "base", Mounts: []string{"code/app"}}); err != nil {
		t.Fatal(err)
	}
	if err := host.Start(ctx, "dev"); code(err) != string(contract.BadMount.Code) {
		t.Errorf("Start of a machine whose folder was swapped as it booted = %v; want %s", err, contract.BadMount.Code)
	}
	asked := technology.Asked()
	if boot := slices.Index(asked, "boot dev share "+home+"/code/app app"); boot < 0 || !slices.Contains(asked[boot:], "stop dev") {
		t.Errorf("the hypervisor was asked %q; want the boot, then the hard stop", asked)
	}
	if fleet, err := host.Machines(ctx); err != nil || len(fleet) != 1 || fleet[0].State != domain.Stopped {
		t.Errorf("the fleet after a swapped share = %v, %v; want dev stopped", fleet, err)
	}

	files.from = 1 << 30
	if err := host.Start(ctx, "dev"); err != nil {
		t.Errorf("Start of a machine whose folder stayed the one read = %v; want it running", err)
	}
}

func housed(home string, files system.Files) func(context.Context) (own.Home, error) {
	return func(context.Context) (own.Home, error) {
		return own.Home{Path: home, Files: files}, nil
	}
}

// invariant: a machine shares the folders of the home it was made with, read again by the door of the home at each
// start, each handed to the run by its absolute path under its last name; a folder the door does not reach, a link
// above all, is refused at the create and leaves no record, and one swapped for a link since is refused at the start,
// and nothing boots.
func TestAMachineSharesTheFoldersOfTheHomeItWasMadeWith(t *testing.T) {
	ctx := context.Background()
	files := &linked{Files: systemfake.NewFiles()}
	files.Folder("code/app")
	files.Folder("notes")
	technology := hypervisorfake.New(guests.Guest{Name: "base"})
	shelf := record.InProcess()
	host := owned(technology, shelf)
	home := t.TempDir()
	host.Home, host.Unshared = housed(home, files), machine.Unshared

	if err := host.Create(ctx, domain.Order{Name: "dev", Image: "base", Mounts: []string{"code/app", "notes"}}); err != nil {
		t.Fatal(err)
	}
	if kept, _, err := host.Book.Get(ctx, "dev"); err != nil || !slices.Equal(kept.Mounts, []string{"code/app", "notes"}) {
		t.Errorf("the record's mounts = %q, %v; want code/app and notes", kept.Mounts, err)
	}
	if err := host.Start(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	if asked, want := technology.Asked(), "boot dev share "+home+"/code/app app share "+home+"/notes notes"; !slices.Contains(asked, want) {
		t.Errorf("the hypervisor was asked %q; want %q", asked, want)
	}

	if err := host.Create(ctx, domain.Order{Name: "lab", Image: "base", Mounts: []string{"gone"}}); code(err) != string(contract.BadMount.Code) {
		t.Errorf("Create sharing a folder not there = %v; want %s", err, contract.BadMount.Code)
	}
	files.Folder("code/link")
	files.links = []string{"code/link"}
	if err := host.Create(ctx, domain.Order{Name: "lab", Image: "base", Mounts: []string{"code/link"}}); code(err) != string(contract.BadMount.Code) {
		t.Errorf("Create sharing a link = %v; want %s", err, contract.BadMount.Code)
	}
	if spwns, err := host.Made(ctx, "lab"); spwns || err != nil {
		t.Errorf("Made(lab) after a refused share = %v, %v; want no record", spwns, err)
	}

	if err := host.Stop(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	files.links = []string{"notes"}
	before := len(technology.Asked())
	if err := host.Start(ctx, "dev"); code(err) != string(contract.BadMount.Code) {
		t.Errorf("Start of a machine whose folder is a link now = %v; want %s", err, contract.BadMount.Code)
	}
	if asked := technology.Asked()[before:]; len(asked) != 0 {
		t.Errorf("a refused share asked the hypervisor %q; want nothing booted", asked)
	}
}

// invariant: the state a program keeps in the home, under `.local/state`, the released Spwn's included, is never
// shared, nor a folder inside it or above it, in any case, though the door of the home reaches each of them as a
// folder: a create asking for one leaves no record and asks the hypervisor nothing.
func TestTheStateAProgramKeepsInTheHomeIsNeverSharedNorAFolderAboveIt(t *testing.T) {
	ctx := context.Background()
	files := &linked{Files: systemfake.NewFiles()}
	files.Folder(".local/state/program/known_hosts")
	files.Folder("code/app")
	technology := hypervisorfake.New(guests.Guest{Name: "base"})
	host := owned(technology, record.InProcess())
	host.Home, host.Unshared = housed(t.TempDir(), files), machine.Unshared
	for _, folder := range []string{".local/state/program", ".local/state/program/known_hosts", ".local/state", ".local", ".LOCAL/State/Program", "code/app,.local/state/program"} {
		mounts, err := domain.Mounts(folder, machine.Unshared)
		if err == nil {
			err = host.Create(ctx, domain.Order{Name: "dev", Image: "base", Mounts: mounts})
		}
		if code(err) != string(contract.BadMount.Code) {
			t.Errorf("--mount %q = %v; want %s", folder, err, contract.BadMount.Code)
		}
		if spwns, err := host.Made(ctx, "dev"); spwns || err != nil {
			t.Errorf("--mount %q left a record: %v, %v", folder, spwns, err)
		}
	}
	if asked := technology.Asked(); len(asked) != 0 {
		t.Errorf("refused shares asked the hypervisor %q; want nothing", asked)
	}
}

// invariant: a folder shared is told from what no machine shares on a real disk by its device and its number, never by
// its name: with HOME above the account's own home, that home and the folders it keeps are refused; so is a name of
// another case, and the folder a kept folder of the home is a link to. Each refusal leaves no record and asks the
// hypervisor nothing, and a folder apart from all of them is still shared.
func TestAFolderSharedIsToldFromWhatNoMachineSharesByItsDeviceAndNumber(t *testing.T) {
	ctx := context.Background()
	users := t.TempDir()
	for _, folder := range []string{"owner/.ssh", "owner/.local/state/program", "owner/code", "vault/state/program", "code/app"} {
		if err := os.MkdirAll(filepath.Join(users, folder), 0o700); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Symlink(filepath.Join(users, "vault"), filepath.Join(users, ".local")); err != nil {
		t.Fatal(err)
	}
	files, err := contracttest.Door(users)
	if err != nil {
		t.Fatal(err)
	}
	technology := hypervisorfake.New(guests.Guest{Name: "base"})
	host := owned(technology, record.InProcess())
	host.Unshared = machine.Unshared
	host.Home = func(context.Context) (own.Home, error) {
		return own.Home{Path: users, Files: files, Account: filepath.Join(users, "owner")}, nil
	}
	for _, folder := range []string{"owner", "owner/.ssh", "owner/.local/state", "owner/.LOCAL/state", "vault", "vault/state/program", "code/app,owner"} {
		mounts, err := domain.Mounts(folder, machine.Unshared)
		if err == nil {
			err = host.Create(ctx, domain.Order{Name: "dev", Image: "base", Mounts: mounts})
		}
		if code(err) != string(contract.BadMount.Code) {
			t.Errorf("--mount %q with HOME %s = %v; want %s", folder, users, err, contract.BadMount.Code)
		}
		if spwns, err := host.Made(ctx, "dev"); spwns || err != nil {
			t.Errorf("--mount %q left a record: %v, %v", folder, spwns, err)
		}
	}
	if asked := technology.Asked(); len(asked) != 0 {
		t.Errorf("refused shares asked the hypervisor %q; want nothing", asked)
	}
	if err := host.Create(ctx, domain.Order{Name: "dev", Image: "base", Mounts: []string{"code/app", "owner/code"}}); err != nil {
		t.Errorf("--mount of two folders apart from all kept = %v; want made", err)
	}
}

// invariant: a folder is shared only by its path from the home: the home whole, a path that climbs or starts at the
// root, a folder of keys, of the Mac's own data or of a Spwn's tree, one above them, caseless, and two folders of one
// last name are refused before the host is asked.
func TestOnlyAFolderInsideTheHomeAndOutsideWhatItKeepsIsShared(t *testing.T) {
	refused := []string{".", "..", "/etc", "a/../b", "a//b", "code/", ".ssh", ".SSH/keys", ".gnupg", "library/Keychains", ".local", ".local/state", ".config", ".local/share/spwn-next/vms", "code/app,other/app", "code/app,code/app", "a:b", "a,,b", "my notes"}
	for _, kept := range machine.Unshared {
		refused = append(refused, kept, kept+"/inside")
	}
	for _, mount := range refused {
		host := fake.New()
		calls := machine.Over(host, nil).Calls
		exit, answered, refused := command.Program{Name: "spwn", Calls: calls}.Told(context.Background(), []string{"machines", "create", "box", "--mount", mount})
		if exit != 2 || answered != "" || !strings.HasPrefix(refused, "machine.bad-mount") {
			t.Errorf("--mount %q: exit %d, answered %q, refused %q; want machine.bad-mount", mount, exit, answered, refused)
		}
	}
	host := fake.New()
	exit, answered, _ := command.Program{Name: "spwn", Calls: machine.Over(host, nil).Calls}.Told(context.Background(), []string{"machines", "create", "box", "--mount", "code/app,notes,Documents/work"})
	if exit != 0 || answered != `{"name":"box","state":"stopped"}`+"\n" {
		t.Errorf("--mount of three folders of the home: exit %d, answered %q; want made", exit, answered)
	}
}
