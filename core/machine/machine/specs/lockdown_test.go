package specs_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"sync"
	"testing"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/own"
)

const (
	printed = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z root@mac-1"
	pinned  = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z"
	another = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMYRnPRb0woo5J/IbiUEUkSJ8kxETUFsKOWJfNno6nc5"
)

// value: the lockdown as it runs in the guest, every step as root, and the login by this Mac's key between the key
// put in and the password taken away.
var lockedDown = []string{
	"as-root /bin/cat /etc/ssh/ssh_host_ed25519_key.pub",
	"as-root /bin/cp /var/db/spwn/mac.pub /var/db/spwn/admin.keys",
	"login mac-1 as admin, pinned " + pinned,
	"as-root /usr/bin/dscl . -delete /Users/admin ShadowHashData",
	"as-root /bin/mkdir -p /var/db/spwn",
	"as-root /usr/bin/touch /var/db/spwn/locked",
	"as-root /bin/test -f /var/db/spwn/locked",
}

// value: a Mac whose image `macos` declares a lockdown, over a fake hypervisor that runs the lockdown it is handed,
// with the port of root of the proofs; what runs in the guest is said, and answered by answer.
type locking struct {
	host       *own.Host
	technology *hypervisorfake.Technology
	mu         sync.Mutex
	ran        []string
	handed     []bool
}

func lockable(answer func(line string) (guests.Ran, error)) *locking {
	l := &locking{technology: hypervisorfake.New(guests.Guest{Name: "macos", Disk: 256}).Mac("macos").Leases("mac-1", guests.Behind, "192.168.64.5").Leases("mac-1", guests.Bridged, "10.0.0.5")}
	l.technology.Inside = func(_ string, command []string) (guests.Ran, error) {
		line := strings.Join(command, " ")
		l.note(line)
		if line == lockedDown[0] {
			return guests.Ran{Output: printed + "\n"}, nil
		}
		if answer != nil {
			return answer(line)
		}
		return guests.Ran{}, nil
	}
	l.host = owned(l.technology, record.InProcess())
	l.host.Locks = func(_ context.Context, image string) (bool, error) { return image == "macos", nil }
	l.host.Keys = keyed{l}
	l.host.Root = func(name string, made bool, run func(context.Context, []string) (system.Ran, error)) system.RootPort {
		l.hand(made)
		return sudoer(name, made, run)
	}
	return l
}

// value: a key of this Mac for the proofs: one step as root puts it in, and its login is said where the guest's lines
// are, so their order is seen.
type keyed struct{ l *locking }

func (k keyed) Install() []system.Admin {
	return []system.Admin{{Does: "put this Mac's key in for admin", Command: system.Command{Program: "/bin/cp", Args: []string{"/var/db/spwn/mac.pub", "/var/db/spwn/admin.keys"}}}}
}

func (k keyed) Prove(_ context.Context, guest, hostKey string) error {
	k.l.note("login " + guest + " as admin, pinned " + hostKey)
	return nil
}

func (l *locking) note(line string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.ran = append(l.ran, line)
}

func (l *locking) hand(made bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.handed = append(l.handed, made)
}

func (l *locking) said() []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return slices.Clone(l.ran)
}

func (l *locking) pin(t *testing.T) string {
	t.Helper()
	kept, _, err := l.host.Book.Get(context.Background(), "mac-1")
	if err != nil {
		t.Fatal(err)
	}
	return kept.HostKey
}

// invariant: a machine made from an image that declares a lockdown is locked down behind the Mac at each start, every
// step run as root through the one port of root in the guest, handed the record that Spwn made it; its host key is
// pinned in its record at the first lockdown, and only then is it booted onto the network.
func TestTheFirstLockdownOfAMacOSMachinePinsItsKeyThenPutsItOnTheNetwork(t *testing.T) {
	ctx := context.Background()
	l := lockable(nil)
	if err := l.host.Create(ctx, domain.Order{Name: "mac-1", Image: "macos"}); err != nil {
		t.Fatal(err)
	}
	if err := l.host.Start(ctx, "mac-1"); err != nil {
		t.Fatal(err)
	}
	if ran := l.said(); !slices.Equal(ran, lockedDown) {
		t.Errorf("the guest ran %q; want the lockdown, each step as root", ran)
	}
	if !slices.Equal(l.handed, []bool{true}) {
		t.Errorf("the port of root was handed made = %v; want true, read from the record", l.handed)
	}
	if key := l.pin(t); key != pinned {
		t.Errorf("the record pins %q; want %q", key, pinned)
	}
	asked := l.technology.Asked()
	if behind, onto := slices.Index(asked, "boot mac-1"), slices.Index(asked, "onto mac-1 en0"); behind < 0 || onto < behind {
		t.Errorf("the hypervisor was asked %q; want a boot behind the Mac, then onto the network", asked)
	}

	if err := l.host.Stop(ctx, "mac-1"); err != nil {
		t.Fatal(err)
	}
	before := len(l.said())
	if err := l.host.Start(ctx, "mac-1"); err != nil {
		t.Fatalf("a second start printing the key pinned = %v; want started", err)
	}
	if ran := l.said(); !slices.Equal(ran[before:], lockedDown) {
		t.Errorf("the second start ran %q; want the lockdown again", ran[before:])
	}
	if where := l.technology.Where("mac-1"); where != "en0" {
		t.Errorf("mac-1 runs at %q; want onto en0", where)
	}
}

// invariant: a lockdown whose dial drops after the host key's print leaves that print pinned, and its guest is
// stopped, never put on the network: the start fails as `machine.unlocked`.
func TestALockdownDroppedAfterItsPrintKeepsThePinAndStopsTheMachine(t *testing.T) {
	ctx := context.Background()
	l := lockable(func(line string) (guests.Ran, error) {
		if strings.Contains(line, "dscl") {
			return guests.Ran{}, errors.New("the guest connection dropped")
		}
		return guests.Ran{}, nil
	})
	if err := l.host.Create(ctx, domain.Order{Name: "mac-1", Image: "macos"}); err != nil {
		t.Fatal(err)
	}
	if err := l.host.Start(ctx, "mac-1"); code(err) != string(contract.Unlocked.Code) {
		t.Fatalf("Start = %v; want %s", err, contract.Unlocked.Code)
	}
	if ran := l.said(); !slices.Equal(ran, lockedDown[:4]) {
		t.Errorf("the guest ran %q; want the print, the key and its login, then the step the dial dropped on", ran)
	}
	if key := l.pin(t); key != pinned {
		t.Errorf("the record pins %q; want the print, %q", key, pinned)
	}
	unbridged(t, l)
}

// invariant: a lockdown with no key of this Mac to put in for `admin` refuses once the host key is pinned, and says
// why: the password of `admin` is never taken away, so the owner can still sign in, and the machine is stopped, never
// put on the network.
func TestALockdownWithNoKeyRefusesAndLeavesThePasswordInPlace(t *testing.T) {
	ctx := context.Background()
	l := lockable(nil)
	l.host.Keys = nil
	if err := l.host.Create(ctx, domain.Order{Name: "mac-1", Image: "macos"}); err != nil {
		t.Fatal(err)
	}
	err := l.host.Start(ctx, "mac-1")
	if code(err) != string(contract.Unlocked.Code) || !strings.Contains(err.Error(), "password is kept") || !strings.Contains(err.Error(), "machines ssh") {
		t.Fatalf("Start with no key = %v; want %s, saying the password is kept until `machines ssh`", err, contract.Unlocked.Code)
	}
	if ran := l.said(); !slices.Equal(ran, lockedDown[:1]) {
		t.Errorf("the guest ran %q; want the print alone, the password kept", ran)
	}
	if key := l.pin(t); key != pinned {
		t.Errorf("the record pins %q; want %q", key, pinned)
	}
	unbridged(t, l)
}

// invariant: a login by this Mac's key that does not answer leaves the password of `admin` in place, and the machine
// stopped.
func TestALockdownWhoseKeyLoginFailsKeepsThePassword(t *testing.T) {
	ctx := context.Background()
	l := lockable(nil)
	l.host.Keys = refusing{}
	if err := l.host.Create(ctx, domain.Order{Name: "mac-1", Image: "macos"}); err != nil {
		t.Fatal(err)
	}
	if err := l.host.Start(ctx, "mac-1"); code(err) != string(contract.Unlocked.Code) {
		t.Fatalf("Start whose key login failed = %v; want %s", err, contract.Unlocked.Code)
	}
	if ran := l.said(); slices.ContainsFunc(ran, func(line string) bool { return strings.Contains(line, "dscl") }) {
		t.Errorf("the guest ran %q; want the password kept", ran)
	}
	unbridged(t, l)
}

// value: a key put in whose login is refused, as a guest that never took it.
type refusing struct{ keyed }

func (refusing) Prove(context.Context, string, string) error {
	return errors.New("the login by the key was refused")
}

// invariant: a guest that prints a host key other than the one its first lockdown pinned is stopped at once, nothing
// more runs as root in it, and the pin is kept as it was.
func TestAMachineAnsweringAnotherHostKeyIsStoppedAndThePinKept(t *testing.T) {
	ctx := context.Background()
	l := lockable(nil)
	if err := l.host.Create(ctx, domain.Order{Name: "mac-1", Image: "macos"}); err != nil {
		t.Fatal(err)
	}
	err := l.host.Book.Amend(ctx, "mac-1", func(kept own.Record, _ bool) ([]byte, error) {
		kept.HostKey = another
		return own.Written(kept)
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := l.host.Start(ctx, "mac-1"); code(err) != string(contract.Unlocked.Code) {
		t.Fatalf("Start = %v; want %s", err, contract.Unlocked.Code)
	}
	if ran := l.said(); !slices.Equal(ran, lockedDown[:1]) {
		t.Errorf("the guest ran %q; want the print alone", ran)
	}
	if key := l.pin(t); key != another {
		t.Errorf("the record pins %q; want the first pin kept, %q", key, another)
	}
	unbridged(t, l)
}

// invariant: a lockdown whose marker is not read back leaves its guest stopped, never on the network.
func TestALockdownWhoseMarkerIsNotReadStopsTheMachine(t *testing.T) {
	ctx := context.Background()
	l := lockable(func(line string) (guests.Ran, error) {
		if strings.Contains(line, "/bin/test") {
			return guests.Ran{Exit: 1}, nil
		}
		return guests.Ran{}, nil
	})
	if err := l.host.Create(ctx, domain.Order{Name: "mac-1", Image: "macos"}); err != nil {
		t.Fatal(err)
	}
	if err := l.host.Start(ctx, "mac-1"); code(err) != string(contract.Unlocked.Code) {
		t.Fatalf("Start = %v; want %s", err, contract.Unlocked.Code)
	}
	unbridged(t, l)
}

// invariant: a guest with no record that Spwn made it is never started, so nothing runs as root in it.
func TestAGuestWithNoRecordIsNeverLockedDown(t *testing.T) {
	ctx := context.Background()
	l := lockable(nil)
	if _, err := l.technology.Create(ctx, "mac-1", "macos"); err != nil {
		t.Fatal(err)
	}
	before := len(l.technology.Asked())
	if err := l.host.Start(ctx, "mac-1"); code(err) != string(contract.NoMachine.Code) {
		t.Fatalf("Start of a guest made by hand = %v; want %s", err, contract.NoMachine.Code)
	}
	if asked, ran := l.technology.Asked()[before:], l.said(); len(asked) != 0 || len(ran) != 0 || len(l.handed) != 0 {
		t.Errorf("a guest with no record was asked %q, ran %q, handed root %v; want nothing", asked, ran, l.handed)
	}
}

// invariant: a guest an image is made from keeps no login its base gave that Spwn did not lock: on Linux the password
// of `admin` is locked as root, through the port of root of a guest Spwn made; a guest with no record runs nothing; a
// lock that does not answer 0 refuses; a macOS guest is left to the lockdown of each start, and runs nothing here.
func TestTheOwnLoginOfAGuestAnImageIsMadeFromIsLocked(t *testing.T) {
	ctx := context.Background()
	exit, ran := 0, []string{}
	technology := hypervisorfake.New(guests.Guest{Name: "build-dev", Running: true}, guests.Guest{Name: "byhand", Running: true}, guests.Guest{Name: "build-mac", Running: true})
	technology.Inside = func(_ string, command []string) (guests.Ran, error) {
		ran = append(ran, strings.Join(command, " "))
		return guests.Ran{Exit: exit}, nil
	}
	shelf := record.InProcess()
	keep(t, shelf, "build-dev", "linux")
	keep(t, shelf, "build-mac", "macos")
	host := owned(technology, shelf)
	if err := host.Seal(ctx, "build-dev", guests.Linux); err != nil {
		t.Fatalf("Seal(build-dev) = %v", err)
	}
	if want := []string{"as-root /usr/bin/passwd -l admin"}; !slices.Equal(ran, want) {
		t.Fatalf("the guest ran %q; want %q", ran, want)
	}
	if err := host.Seal(ctx, "byhand", guests.Linux); code(err) != string(system.NotMade.Code) || len(ran) != 1 {
		t.Errorf("Seal of a guest made by hand = %v, ran %q; want %s and nothing run", err, ran, system.NotMade.Code)
	}
	if err := host.Seal(ctx, "build-mac", guests.MacOS); err != nil || len(ran) != 1 {
		t.Errorf("Seal of a macOS guest = %v, ran %q; want nothing run, its lockdown at each start takes the password", err, ran)
	}
	exit = 1
	if err := host.Seal(ctx, "build-dev", guests.Linux); err == nil {
		t.Error("a lock that answered exit 1 was taken for done")
	}
}

func unbridged(t *testing.T, l *locking) {
	t.Helper()
	if where := l.technology.Where("mac-1"); where != "" {
		t.Errorf("mac-1 runs at %q; want it stopped", where)
	}
	if slices.ContainsFunc(l.technology.Asked(), func(said string) bool { return strings.HasPrefix(said, "onto ") }) {
		t.Errorf("the hypervisor was asked %q; want no boot onto the network", l.technology.Asked())
	}
}
