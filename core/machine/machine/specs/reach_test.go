package specs_test

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/own"
	"spwn.sh/core/machine/machine/specs/fake"
)

// value: the public line a device key of the proofs answers, as a Secure Enclave's P-256 key is written, its comment
// after it.
func deviceLine(t *testing.T) (line, key string) {
	t.Helper()
	private, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	point, err := private.PublicKey.Bytes()
	if err != nil {
		t.Fatal(err)
	}
	var blob []byte
	for _, field := range [][]byte{[]byte("ecdsa-sha2-nistp256"), []byte("nistp256"), point} {
		blob = binary.BigEndian.AppendUint32(blob, uint32(len(field)))
		blob = append(blob, field...)
	}
	key = "ecdsa-sha2-nistp256 " + base64.StdEncoding.EncodeToString(blob)
	return key + " mac-1", key
}

// value: the print OpenSSH's `ssh-keygen -lf` writes of the host key pinned, read on a Linux bench.
const sshPrint = "SHA256:os3JQj8ET+cPmlk6Ip3o8h9Pct7TFHgPmR11HFff6KQ"

// invariant: a host key's print is the one ssh writes of it, so a dial pinned to it is answered by that key alone.
func TestThePrintOfAPinnedHostKeyIsTheOneSshWrites(t *testing.T) {
	if got, err := own.Fingerprint(pinned); err != nil || got != sshPrint {
		t.Fatalf("Fingerprint = %q, %v; want %q", got, err, sshPrint)
	}
	for _, unpinned := range []string{"", "ssh-rsa AAAA", pinned + " root@mac", "ecdsa-sha2-nistp256 " + strings.Repeat("A", 68)} {
		if got, err := own.Fingerprint(unpinned); err == nil {
			t.Errorf("Fingerprint(%q) = %q; want refused", unpinned, got)
		}
	}
}

// value: a dial of the proofs: each address and print it was handed, and a shell that runs what it is told.
type dialing struct {
	dialed []string
	ran    [][]string
	exit   int
	err    error
}

func (d *dialing) reach(_ context.Context, address, fingerprint string) (gateway.Shell, error) {
	d.dialed = append(d.dialed, address+" "+fingerprint)
	if d.err != nil {
		return nil, d.err
	}
	return answering{d}, nil
}

type answering struct{ d *dialing }

func (s answering) Run(_ context.Context, words []string, _ []byte) (gateway.Said, error) {
	s.d.ran = append(s.d.ran, words)
	return gateway.Said{Exit: s.d.exit}, nil
}

func (answering) Close() error { return nil }

// value: a key of the proofs, answering a line or a refusal.
type lined struct {
	line string
	err  error
}

func (l lined) Own(context.Context) (string, error) { return l.line, l.err }

// value: the home of the user `admin` inside a guest of each system, from the root of the guest's own disk: never a
// folder of the owner's machine.
var guestHomes = map[string]string{"macos": "Users/admin", "linux": "home/admin"}

// invariant: this Mac's device key is put in for `admin` as the one line its `authorized_keys` holds, in the home
// its system gives `admin`, its type and key alone with the comment dropped, handed to the shell as one parameter and
// never read as words; a line that is not one P-256 key is refused before any step, and a Mac with no device key
// answers `Unkeyed`.
func TestTheDeviceKeyIsPutInForAdminAsOneWordTheShellNeverReads(t *testing.T) {
	ctx := context.Background()
	answered, line := deviceLine(t)
	for system, home := range guestHomes {
		steps, err := own.Keyed{Own: lined{line: answered}.Own}.Install(ctx, system)
		if err != nil {
			t.Fatal(err)
		}
		var written []string
		for _, step := range steps {
			if step.Command.Program == "/bin/sh" {
				written = step.Command.Args
			}
			if last := step.Command.Args[len(step.Command.Args)-1]; step.Command.Program != "/bin/sh" && last != "/"+home+"/.ssh" {
				t.Errorf("%s: %s acts on %s; want /%s/.ssh", system, step.Command.Program, last, home)
			}
		}
		if len(written) != 4 || written[0] != "-c" || written[2] != "sh" || written[3] != line || strings.Contains(written[1], line) || !strings.HasSuffix(written[1], "> /"+home+"/.ssh/authorized_keys") {
			t.Errorf("%s: the write of authorized_keys is %q; want the line as the shell's first parameter alone, into %s", system, written, home)
		}
	}
	for _, bad := range []string{"ecdsa-sha2-nistp256 AAAA'; touch /pwned; '", "ssh-ed25519 AAAA", ""} {
		if _, err := (own.Keyed{Own: lined{line: bad}.Own}).Install(ctx, "linux"); err == nil || errors.Is(err, own.Unkeyed) {
			t.Errorf("Install of %q = %v; want refused as no P-256 key", bad, err)
		}
	}
	if _, err := (own.Keyed{Own: lined{err: errors.New("device.no-key")}.Own}).Install(ctx, "linux"); !errors.Is(err, own.Unkeyed) {
		t.Errorf("Install with no device key = %v; want Unkeyed", err)
	}
	if _, err := (own.Keyed{}).Install(ctx, "linux"); !errors.Is(err, own.Unkeyed) {
		t.Errorf("Install with no port to the device key = %v; want Unkeyed", err)
	}
}

// invariant: the login that proves the key dials the guest's address under the print of the host key pinned, and
// only a command that answered exit 0 proves it.
func TestTheKeyLoginDialsUnderThePinAndMustAnswer(t *testing.T) {
	ctx := context.Background()
	want, _ := own.Fingerprint(pinned)
	d := &dialing{}
	if err := (own.Keyed{Own: lined{}.Own, Reach: d.reach}).Prove(ctx, "192.168.64.5", pinned); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(d.dialed, []string{"192.168.64.5 " + want}) || len(d.ran) != 1 {
		t.Errorf("dialed %q, ran %q; want one dial under %s and one command", d.dialed, d.ran, want)
	}
	d = &dialing{exit: 1}
	if err := (own.Keyed{Own: lined{}.Own, Reach: d.reach}).Prove(ctx, "192.168.64.5", pinned); err == nil {
		t.Error("a login that answered exit 1 proved the key; want refused")
	}
	d = &dialing{err: errors.New("the guest answered with another host key")}
	if err := (own.Keyed{Own: lined{}.Own, Reach: d.reach}).Prove(ctx, "192.168.64.5", pinned); err == nil {
		t.Error("a dial refused proved the key; want refused")
	}
	if err := (own.Keyed{Own: lined{}.Own}).Prove(ctx, "192.168.64.5", pinned); err == nil {
		t.Error("no dial proved the key; want refused")
	}
}

// invariant: a machine the engine made is dialed at the address its hypervisor says it runs at, under the print of
// the host key its record pins; one with no pin answers no print, and one that does not run is dialed nowhere.
func TestAMachineIsDialedAtItsAddressUnderThePinItsRecordHolds(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "base", Disk: 20}).Leases("dev", guests.Behind, "192.168.64.7")
	host := owned(technology, record.InProcess())
	d := &dialing{}
	host.Reach = d.reach
	if err := host.Create(ctx, domain.Order{Name: "dev", Image: "base"}); err != nil {
		t.Fatal(err)
	}
	if print, err := host.Pinned(ctx, "dev"); err != nil || print != "" {
		t.Fatalf("Pinned before any pin = %q, %v; want none", print, err)
	}
	if print, err := host.Pinned(ctx, "nobody"); err != nil || print != "" {
		t.Fatalf("Pinned of no machine = %q, %v; want none", print, err)
	}
	err := host.Book.Amend(ctx, "dev", func(kept own.Record, _ bool) ([]byte, error) {
		kept.HostKey = pinned
		return own.Written(kept)
	})
	if err != nil {
		t.Fatal(err)
	}
	want, _ := own.Fingerprint(pinned)
	if print, err := host.Pinned(ctx, "dev"); err != nil || print != want {
		t.Fatalf("Pinned = %q, %v; want %q", print, err, want)
	}
	if shell, err := host.Dial(ctx, "dev", want); err == nil || shell != nil || len(d.dialed) != 0 {
		t.Fatalf("Dial of a machine that does not run = %v, %v, dialed %q; want refused, nothing dialed", shell, err, d.dialed)
	}
	if err := host.Start(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	if _, err := host.Dial(ctx, "dev", want); err != nil || !slices.Equal(d.dialed, []string{"192.168.64.7 " + want}) {
		t.Fatalf("Dial = %v, dialed %q; want the lease behind the Mac under the pin", err, d.dialed)
	}
}

// invariant: a machine never locked down is pinned at its first boot by the key it prints over the hypervisor's
// channel, before anything dials it, and every later boot must print that key again: one that prints another, or
// none, is stopped, answers `machine.unpinned`, and keeps the pin it had.
func TestAMachineNeverLockedDownIsPinnedAtItsFirstBootOverTheHypervisorsChannel(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "base", Disk: 20}).Leases("dev", guests.Behind, "192.168.64.7")
	host := owned(technology, record.InProcess())
	d := &dialing{}
	host.Reach = d.reach
	if err := host.Create(ctx, domain.Order{Name: "dev", Image: "base"}); err != nil {
		t.Fatal(err)
	}
	if err := host.Start(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	want, _ := own.Fingerprint(hypervisorfake.HostKey)
	if print, err := host.Pinned(ctx, "dev"); err != nil || print != want {
		t.Fatalf("Pinned after the first boot = %q, %v; want %q", print, err, want)
	}
	if !slices.Contains(technology.Asked(), "exec dev") || len(d.dialed) != 0 {
		t.Fatalf("asked %q, dialed %q; want the key read over the hypervisor's channel and nothing dialed", technology.Asked(), d.dialed)
	}
	for _, printed := range []guests.Ran{{Output: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKdHCmQ1nX6E1rIw7Bp4Ag8Fz2uJ3c5Wl3P5vXy5S8bN\n"}, {}, {Output: hypervisorfake.HostKey, Exit: 1}} {
		if err := host.Stop(ctx, "dev"); err != nil {
			t.Fatal(err)
		}
		technology.Answers("/bin/cat", printed)
		if err := host.Start(ctx, "dev"); code(err) != string(contract.Unpinned.Code) {
			t.Fatalf("a boot printing %q = %v; want %s", printed.Output, err, contract.Unpinned.Code)
		}
		if listed, _ := host.Machines(ctx); len(listed) != 1 || listed[0].State != domain.Stopped {
			t.Fatalf("after a boot printing %q the fleet is %v; want it stopped", printed.Output, listed)
		}
		if print, _ := host.Pinned(ctx, "dev"); print != want {
			t.Fatalf("the pin became %q; want it kept, %q", print, want)
		}
	}
}

// value: a guest of the proofs as the hypervisor's channel reaches it: it prints the fake's host key once its agent
// answers, after booting refusals, runs each step root is handed, keeping the one line each `authorized_keys` is
// written, by its path, and answers exit 1 to the program it refuses and to any it does not know. Its sshd lets in
// only a key its user's `authorized_keys` holds.
type keyedGuest struct {
	mu      sync.Mutex
	trusted map[string]string
	refuses string
	booting int
}

func (g *keyedGuest) inside(_ string, command []string) (guests.Ran, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	switch {
	case len(command) > 0 && command[0] == "/bin/cat" && g.booting > 0:
		g.booting--
		return guests.Ran{}, errors.New("the guest agent does not answer yet")
	case len(command) > 0 && command[0] == "/bin/cat":
		return guests.Ran{Output: hypervisorfake.HostKey + " root@guest\n"}, nil
	case len(command) < 2 || command[0] != "as-root" || command[1] == g.refuses:
		return guests.Ran{Exit: 1}, nil
	case command[1] == "/bin/sh" && len(command) == 6:
		_, file, _ := strings.Cut(command[3], "> ")
		if g.trusted == nil {
			g.trusted = map[string]string{}
		}
		g.trusted[file] = command[5]
	case !slices.Contains([]string{"/bin/mkdir", "/bin/chown", "/usr/sbin/chown", "/bin/chmod"}, command[1]):
		return guests.Ran{Exit: 1}, nil
	}
	return guests.Ran{}, nil
}

func (g *keyedGuest) lets(home, key string) bool {
	g.mu.Lock()
	defer g.mu.Unlock()
	return key != "" && g.trusted["/"+home+"/.ssh/authorized_keys"] == key
}

// value: a start of the proofs: a fleet of the engine's own over a guest of that system that holds the program
// 0.1.0, with this Mac's device key or none, the port of root of the proofs, and an sshd that lets in only the key
// its user `admin` trusts, under the pin; what the start answered, the guest's program, and whether it was dialed.
type started struct {
	err     error
	program []byte
	running bool
	dialed  int
}

func start(t *testing.T, system string, inside *keyedGuest, device lined, programs map[string]machine.Program) started {
	t.Helper()
	ctx := context.Background()
	print, _ := own.Fingerprint(hypervisorfake.HostKey)
	technology := hypervisorfake.New(guests.Guest{Name: "base", Disk: 300}).Leases("dev", guests.Behind, "192.168.64.7")
	if system == "macos" {
		technology.Mac("base")
	}
	home := guestHomes[system]
	technology.Inside = inside.inside
	guest := fake.NewGuest(print).Lay(domain.ProgramPath, fake.Built("0.1.0"))
	_, key, _ := strings.Cut(device.line, " ")
	key, _, _ = strings.Cut(key, " ")
	dialed := 0
	reach := func(_ context.Context, _, fingerprint string) (machine.Shell, error) {
		dialed++
		switch {
		case fingerprint != guest.Print:
			return nil, errors.New("the guest answered with another host key")
		case !inside.lets(home, "ecdsa-sha2-nistp256 "+key):
			return nil, errors.New("admin@192.168.64.7: Permission denied (publickey)")
		}
		return guest, nil
	}
	open := func(context.Context) (guests.Hypervisor, error) {
		return hypervisorfake.Hypervisor{Technology: technology}, nil
	}
	fleet := machine.Own(open, record.InProcess(), func() time.Time { return made }, nil, sudoer, nil, nil, device.Own, reach, programs, nil)
	router := &call.Router{}
	router.List(fleet.Calls...)
	if _, err := call.Ask(ctx, router, contract.Create, contract.CreateInput{Name: "dev", Image: "base"}); err != nil {
		t.Fatal(err)
	}
	_, err := call.Ask(ctx, router, contract.Start, contract.NameInput{Name: "dev"})
	listed, listing := call.Ask(ctx, router, contract.List, contract.FleetInput{})
	if listing != nil || len(listed.Machines) != 1 {
		t.Fatalf("the fleet after the start = %v, %v; want the one machine", listed, listing)
	}
	return started{err: err, program: guest.Files()[domain.ProgramPath], running: listed.Machines[0].State == string(domain.Running), dialed: dialed}
}

// invariant: a start of a machine the engine made, Linux and macOS alike, puts this Mac's device key in for its user
// `admin` over the hypervisor's channel, then answers only once the guest runs the program this build ships for its
// system, written over a dial its sshd let in by that key alone; a machine of a system the build ships none for is
// started and left as it is.
func TestAStartKeepsTheProgramThisBuildShipsForTheMachinesSystem(t *testing.T) {
	answered, _ := deviceLine(t)
	for _, system := range []string{"linux", "macos"} {
		for _, ships := range []bool{true, false} {
			programs := map[string]machine.Program{}
			if ships {
				programs[system] = machine.Program{Bytes: fake.Built("0.2.0"), Version: "0.2.0"}
			}
			got := start(t, system, &keyedGuest{}, lined{line: answered}, programs)
			if got.err != nil || !got.running {
				t.Fatalf("a start of a %s guest, shipping %v = %v, running %v; want it kept and running", system, ships, got.err, got.running)
			}
			want := fake.Built("0.1.0")
			if ships {
				want = fake.Built("0.2.0")
			}
			if !slices.Equal(got.program, want) {
				t.Errorf("a %s guest, shipping %v: the program in its place is %q; want %q", system, ships, got.program, want)
			}
		}
	}
}

// invariant: a start that cannot keep the program never leaves the machine running half kept: a guest whose step of
// the key answered exit 1 is stopped before anything dials it, and one whose sshd refused the dial, a Mac with no
// device key above all, is stopped too; each start answers `machine.unreached`, and says the machine was stopped.
func TestAStartThatCannotReachTheGuestStopsItAndSaysWhy(t *testing.T) {
	answered, _ := deviceLine(t)
	programs := map[string]machine.Program{"linux": {Bytes: fake.Built("0.2.0"), Version: "0.2.0"}}
	for _, c := range []struct {
		does   string
		inside *keyedGuest
		device lined
		dialed int
	}{
		{"a guest that refuses the key's folder", &keyedGuest{refuses: "/bin/chmod"}, lined{line: answered}, 0},
		{"a Mac with no device key", &keyedGuest{}, lined{err: errors.New("device.no-key")}, 1},
	} {
		got := start(t, "linux", c.inside, c.device, programs)
		if code(got.err) != string(contract.Unreached.Code) || !strings.Contains(got.err.Error(), "stopped") {
			t.Errorf("%s: start = %v; want %s, saying it was stopped", c.does, got.err, contract.Unreached.Code)
		}
		if got.running || got.dialed != c.dialed || !slices.Equal(got.program, fake.Built("0.1.0")) {
			t.Errorf("%s: running %v, dialed %d times, program %q; want stopped, dialed %d times, the program kept", c.does, got.running, got.dialed, got.program, c.dialed)
		}
	}
}

// invariant: the host key is read over the hypervisor's channel only once the guest's agent answers: a boot whose
// agent does not answer yet is asked again, with a wait that grows, and pinned as soon as it prints its key.
func TestTheHostKeyIsReadOnceTheGuestsAgentAnswers(t *testing.T) {
	answered, _ := deviceLine(t)
	got := start(t, "linux", &keyedGuest{booting: 3}, lined{line: answered}, map[string]machine.Program{})
	if got.err != nil || !got.running {
		t.Fatalf("a start whose agent answered at its fourth ask = %v, running %v; want it pinned and running", got.err, got.running)
	}
}

// invariant: a fleet the engine did not make pins nothing and dials nothing.
func TestAFleetTheEngineDidNotMakeIsNeverDialed(t *testing.T) {
	ctx := context.Background()
	reach := machine.Over(nil, nil).Guests()
	if print, err := reach.Pinned(ctx, "dev"); err != nil || print != "" {
		t.Errorf("Pinned = %q, %v; want none", print, err)
	}
	if shell, err := reach.Dial(ctx, "dev", "SHA256:"+strings.Repeat("A", 43)); err == nil || shell != nil {
		t.Errorf("Dial = %v, %v; want refused", shell, err)
	}
}
