package calls_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/netip"
	"strings"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	core "github.com/jterrazz/studio-station/apps/engine/core/contract"
	coremachine "github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	machinesfake "github.com/jterrazz/studio-station/apps/engine/machines/adapter/fake"
	machines "github.com/jterrazz/studio-station/apps/engine/machines/calls"
	machinescontract "github.com/jterrazz/studio-station/apps/engine/machines/contract"
	setupcontract "github.com/jterrazz/studio-station/apps/engine/setup/contract"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

const macAccount = "you"

func lockingDown(t *testing.T) *machines.Machinist {
	t.Helper()
	m, _ := lockingDownOn(t, memoryPrefs{})
	return m
}

// value: a Mac whose account is macAccount, holding mac-1, made as its
// image's own account, and old-1, a record that names no user.
func lockingDownOn(t *testing.T, prefs core.Preferences) (*machines.Machinist, *machinesfake.Store) {
	t.Helper()
	w := &world.World{ThisMac: "mac"}
	p := machines.Prefs{Name: setupcontract.Name(prefs), Macs: machinescontract.Macs(prefs)}
	if err := p.Name.Set("mac"); err != nil {
		t.Fatal(err)
	}
	store := machinesfake.StoreOf(w, "mac")
	for _, r := range []model.Record{
		{Name: "mac-1", Image: catalog.MacOSImage, Lifetime: model.Ephemeral, MemoryBytes: 8 << 30, User: catalog.UpstreamLogin.User},
		{Name: "old-1", Image: catalog.MacOSImage, Lifetime: model.Ephemeral, MemoryBytes: 8 << 30},
	} {
		if err := store.Put(t.Context(), r); err != nil {
			t.Fatal(err)
		}
	}
	macos := catalog.Image{Name: catalog.MacOSImage, Kind: catalog.MacOS, FirstLogin: "images/macos-firstlogin.sh"}
	return machines.New(&stillMac{at: time.Date(2026, 11, 23, 10, 0, 0, 0, time.UTC)}, machinesfake.HypervisorOf(w, "mac", "hypervisor", nil), p, store, noTailnet{}, &images{built: true}, &idleEngine{}, nil, machines.Options{
		ThisMachine: catalog.Mac, Images: []catalog.Image{macos}, KnownHosts: "/state/known_hosts", Logs: "/state/logs", User: macAccount,
		Hardware:    func(context.Context) coremachine.Hardware { return coremachine.Hardware{Memory: 16 << 30, CPUs: 8} },
		GuestBinary: func() ([]byte, error) { return []byte("station"), nil },
	}), store
}

// invariant: a VM is dialed as the user its record names; a record that
// names none, written before a VM's user was recorded, as its Mac's account,
// as it was dialed then.
func TestAVMIsDialedAsTheUserItsRecordNames(t *testing.T) {
	m := lockingDown(t)
	at := netip.MustParseAddrPort("192.168.64.2:22")
	for vm, want := range map[string]string{"mac-1": catalog.UpstreamLogin.User, "old-1": macAccount} {
		target, err := m.GuestTarget(t.Context(), vm, at)
		if err != nil || target.User != want {
			t.Errorf("%s is dialed as %q, %v; want %q", vm, target.User, err, want)
		}
		ssh, err := m.SSH(t.Context(), vm)
		if err != nil || ssh.User != want {
			t.Errorf("%s's ssh command is %q, %v; want its user %q", vm, ssh.Command, err, want)
		}
	}
}

// invariant: a record that names no user gains, at its next save, the one
// it read as; a user a record names is its create's, and no save replaces it.
func TestASaveWritesAUserOnlyWhereTheRecordNamesNone(t *testing.T) {
	m, store := lockingDownOn(t, memoryPrefs{})
	for vm, want := range map[string]string{"mac-1": catalog.UpstreamLogin.User, "old-1": macAccount} {
		rec, err := m.VM(vm, "")
		if err != nil {
			t.Fatal(err)
		}
		rec.User = "someone-else"
		if vm == "old-1" {
			rec.User = macAccount
		}
		if err := m.Save(rec); err != nil {
			t.Fatal(err)
		}
		if got, err := store.Get(t.Context(), vm); err != nil || got.User != want {
			t.Errorf("%s's record names %q after a save, %v; want %q", vm, got.User, err, want)
		}
	}
}

// invariant: a lockdown makes no user: it locks its image's own account, and
// a VM whose record names another is stopped, never locked as a user it does
// not hold.
func TestALockdownLocksOnlyTheImagesOwnAccount(t *testing.T) {
	m := lockingDown(t)
	if _, ok, err := m.LockdownOf(t.Context(), machinescontract.GuestTarget{VM: "mac-1", User: catalog.UpstreamLogin.User}); err != nil || !ok {
		t.Fatalf("the image's own account: lockdown %v, %v; want it made", ok, err)
	}
	for _, user := range []string{macAccount, "Admin", "root", ""} {
		_, ok, err := m.LockdownOf(t.Context(), machinescontract.GuestTarget{VM: "old-1", User: user})
		if err == nil || ok {
			t.Errorf("user %q: lockdown %v, %v; want it refused", user, ok, err)
			continue
		}
		if !errors.As(err, new(*machinescontract.LockdownError)) {
			t.Errorf("user %q: %v is not a lockdown failure, so its VM would not be stopped", user, err)
		}
		if !strings.Contains(err.Error(), "make it again") {
			t.Errorf("user %q: %q names no way out", user, err)
		}
	}
}

func TestALockdownThatCannotBeReadIsNoLockdownFailure(t *testing.T) {
	_, _, err := lockingDown(t).LockdownOf(t.Context(), machinescontract.GuestTarget{VM: "mac-2", User: catalog.UpstreamLogin.User})
	if err == nil || errors.As(err, new(*machinescontract.LockdownError)) {
		t.Errorf("a VM its store does not hold came back %v; want its own error, no lockdown failure", err)
	}
}

func TestPreferencesThatCannotBeReadAreTheDialsOwnError(t *testing.T) {
	at := netip.MustParseAddrPort("192.168.64.2:22")
	prefs := &unreadableOnce{memoryPrefs: memoryPrefs{}}
	m, _ := lockingDownOn(t, prefs)
	prefs.group = machinescontract.GroupMacs
	_, err := m.GuestTarget(t.Context(), "mac-1", at)
	if err == nil || errors.As(err, new(*machinescontract.LockdownError)) {
		t.Errorf("macs read once in error: GuestTarget came back %v; want the read's own error, so its VM is not stopped", err)
	}
}

type unreadableOnce struct {
	memoryPrefs
	group string
}

func (p *unreadableOnce) Read(group string, v any) error {
	if group == p.group {
		p.group = ""
		return errors.New("read preferences.json: input/output error")
	}
	return p.memoryPrefs.Read(group, v)
}

func TestALockdownsValuesNameNoUserButTheImagesAndCarryTheHashOfItsBinary(t *testing.T) {
	l, ok, err := lockingDown(t).LockdownOf(t.Context(), machinescontract.GuestTarget{VM: "mac-1", User: catalog.UpstreamLogin.User})
	if err != nil || !ok {
		t.Fatal(ok, err)
	}
	lines := strings.Split(strings.TrimSuffix(l.Values, "\n"), "\n")
	sum := sha256.Sum256([]byte("station"))
	if len(lines) != 4 || lines[1] != catalog.UpstreamLogin.User || lines[2] != catalog.UpstreamLogin.Password || lines[3] != hex.EncodeToString(sum[:]) || string(l.Binary) != "station" {
		t.Fatalf("values %q, binary %q; want the key, the image's login and the binary's sha256, and no other user", lines, l.Binary)
	}
	if l.Login.User != catalog.UpstreamLogin.User || l.Login.Password != catalog.UpstreamLogin.Password || l.Login.Key != "" {
		t.Fatalf("the lockdown's login is %+v; want the image's own account by its published password", l.Login)
	}
	script := string(l.Script)
	reads := strings.Count(script, "IFS= read -r ")
	if reads != len(lines) {
		t.Fatalf("the script reads %d values and is given %d", reads, len(lines))
	}
	for i, name := range []string{"IMAGE_KEY", "LOGIN_USER", "LOGIN_PASSWORD", "BIN_SHA256"} {
		at := strings.Index(script, "IFS= read -r "+name+"\n")
		if at < 0 || strings.Count(script[:at], "IFS= read -r ") != i {
			t.Errorf("the script does not read %s as its value %d", name, i+1)
		}
	}
}

func TestALockdownFolderIsTakenOnlyAsMktempPrintsIt(t *testing.T) {
	var l machines.Lockdown
	if dir, err := l.Folder(machinescontract.GuestResult{Stdout: "/tmp/station.Ab12Cd34\n"}); err != nil || dir != "/tmp/station.Ab12Cd34" {
		t.Fatalf("a made folder came back %q, %v", dir, err)
	}
	for name, made := range map[string]machinescontract.GuestResult{
		"a failed mktemp":     {Code: 1, Stdout: "/tmp/station.Ab12Cd34\n", Stderr: "mktemp: failed\n"},
		"another folder":      {Stdout: "/var/tmp/station.Ab12Cd34\n"},
		"a path out of it":    {Stdout: "/tmp/station.Ab12/../../etc\n"},
		"a space in it":       {Stdout: "/tmp/station.Ab12 Cd34\n"},
		"two lines":           {Stdout: "/tmp/station.Ab12Cd34\n/tmp/station.Ef56Gh78\n"},
		"a command after it":  {Stdout: "/tmp/station.Ab12Cd34;rm\n"},
		"nothing":             {},
		"the template itself": {Stdout: "/tmp/station.\n"},
	} {
		if dir, err := l.Folder(made); err == nil {
			t.Errorf("%s: %q taken as the folder %q", name, made.Stdout, dir)
		}
	}
}

// invariant: init records this Mac and nothing about a VM's user, whatever
// its account.
func TestInitWritesNoUserOfAVM(t *testing.T) {
	for _, account := range []string{"jterrazz.ops", "Jterrazz", "admin", "root"} {
		prefs := memoryPrefs{}
		w := &world.World{ThisMac: "mac"}
		p := machines.Prefs{Name: setupcontract.Name(prefs), Macs: machinescontract.Macs(prefs)}
		m := machines.New(&stillMac{at: time.Date(2026, 11, 23, 10, 0, 0, 0, time.UTC)}, machinesfake.HypervisorOf(w, "mac", "hypervisor", nil), p, machinesfake.StoreOf(w, "mac"), noTailnet{}, &images{built: true}, &idleEngine{}, nil, machines.Options{
			ThisMachine: catalog.Mac, User: account, KnownHosts: "/state/known_hosts", Logs: "/state/logs",
		})
		note, err := m.Init("mac")
		if err != nil || note != "" {
			t.Errorf("account %q: init said %q, %v; want nothing", account, note, err)
		}
		for group := range prefs {
			if group != setupcontract.GroupName && group != machinescontract.GroupMacs {
				t.Errorf("account %q: init wrote the group %q", account, group)
			}
		}
	}
}
