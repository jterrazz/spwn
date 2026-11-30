//go:build sshd

package sshd_test

import (
	"context"
	"crypto/ecdsa"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"flag"
	"os"
	"strings"
	"testing"
	"time"

	devicefake "spwn.sh/core/engine/device/specs/fake"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	machine "spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
)

// value: the real sshd the story dials, as `make sshd-story` stands it in a throwaway container: its address, the
// user it lets in, the print of its ed25519 host key, and the device key it was given, a P-256 key in PEM.
var (
	address = flag.String("address", "", "the address of the sshd")
	user    = flag.String("user", "", "the user it lets in")
	pin     = flag.String("pin", "", "the SHA256 print of its host key")
	keyFile = flag.String("key", "", "the device key it trusts, in PEM")
)

// value: a device key read from a file, signing as an enclave does: the SHA-256 of the message, in ASN.1; signed counts
// each signature.
type enclave struct {
	private *ecdsa.PrivateKey
	line    string
	signed  int
}

func (e *enclave) own(context.Context) (string, error) { return e.line, nil }

func (e *enclave) sign(_ context.Context, message []byte) (string, []byte, error) {
	e.signed++
	sum := sha256.Sum256(message)
	der, err := ecdsa.SignASN1(rand.Reader, e.private, sum[:])
	return e.line, der, err
}

func dialer(t *testing.T) (link.Link, *enclave) {
	t.Helper()
	raw, err := os.ReadFile(*keyFile)
	if err != nil {
		t.Fatal(err)
	}
	block, _ := pem.Decode(raw)
	if block == nil {
		t.Fatalf("%s holds no PEM block", *keyFile)
	}
	private, err := x509.ParseECPrivateKey(block.Bytes)
	if err != nil {
		t.Fatal(err)
	}
	key := &enclave{private: private, line: devicefake.Line(&private.PublicKey)}
	return link.Compose(link.Given{Build: channel.Build{Version: "0.0.0"}, Own: key.own, Sign: key.sign}), key
}

// value: the shell of the link as the machine brick reads one.
type shell struct{ *link.Shell }

func (s shell) Run(ctx context.Context, words []string, input []byte) (machine.Said, error) {
	ran, err := s.Shell.Run(ctx, words, input, 1<<20)
	return machine.Said{Output: ran.Output, Errors: ran.Errors, Exit: ran.Exit}, err
}

// value: the hypervisor as the machine brick sees it, a start booting the guest behind the Mac.
type behind struct{ *hypervisorfake.Technology }

func (b behind) Start(ctx context.Context, name string, _ guests.Network, _ guests.Lockdown) error {
	return b.Boot(ctx, name)
}

func (behind) Opened(context.Context, []string, guests.Lockdown) ([]guests.Stopped, error) {
	return nil, nil
}

func ask(t *testing.T, fleet machine.Fleet, name string, in any) {
	t.Helper()
	raw, err := json.Marshal(in)
	if err != nil {
		t.Fatal(err)
	}
	for _, handler := range fleet.Calls {
		if handler.Meta().Name == name {
			if _, err := handler.Invoke(confirmation.Given(context.Background()), raw, nil); err != nil {
				t.Fatalf("%s: %v", name, err)
			}
			return
		}
	}
	t.Fatal(call.Unknown.Of(name))
}

func code(err error) string {
	var known *failure.Error
	if errors.As(err, &known) {
		return string(known.Mode.Code)
	}
	return ""
}

func script(says string) []byte { return []byte("#!/bin/sh\necho " + says + "\n") }

// invariant: against a real sshd of a current OpenSSH, a guest is dialed under the print of its pinned ed25519 host key
// alone, nothing signed before it is proved; a command's words reach it as the same words, whatever a shell would
// read in them; and the program of this build is kept there: written beside its place, summed by the guest, put in
// place with the one before kept as `.prev`, left as it is once there, and the one before put back when the new one
// does not answer its version.
func TestAMachineIsReachedUnderItsPinnedHostKeyAndKeptAtThisBuildOverARealSSHD(t *testing.T) {
	if *address == "" {
		t.Skip("no sshd named: `make sshd-story` stands one in a throwaway container")
	}
	ctx := context.Background()
	dial, key := dialer(t)
	if sh, err := dial.ReachGuest(ctx, *address, *user, "SHA256:"+strings.Repeat("A", 43)); sh != nil || err == nil || key.signed != 0 {
		t.Fatalf("a print not the sshd's: %v, %d signatures; want refused before any", err, key.signed)
	}
	sh, err := dial.ReachGuest(ctx, *address, *user, *pin)
	if err != nil {
		t.Fatalf("the pinned print: %v", err)
	}
	words := "a'b; echo pwned $(id) \"c\" `x` \\ *"
	ran, err := sh.Run(ctx, []string{"printf", "%s", words}, nil, 1<<20)
	if err != nil || ran.Exit != 0 || ran.Output != words {
		t.Errorf("printf of %q answered %q, exit %d, %v", words, ran.Output, ran.Exit, err)
	}
	if ran, err := sh.Run(ctx, []string{"head", "-c", "100000", "/dev/zero"}, nil, 1000); err != nil || len(ran.Output) != 1000 {
		t.Errorf("a command printing past the bound kept %d bytes, %v; want 1000", len(ran.Output), err)
	}
	cut, cancel := context.WithTimeout(ctx, 2*time.Second)
	began := time.Now()
	ran, err = sh.Run(cut, []string{"sh", "-c", "echo before; sleep 30"}, nil, 1<<20)
	cancel()
	if took := time.Since(began); err == nil || ran.Output != "before\n" || took > 5*time.Second {
		t.Errorf("a command ended by its context answered %q, %v, after %s; want what it wrote before, and the cut at once", ran.Output, err, took)
	}
	_ = sh.Close()

	technology := hypervisorfake.New(guests.Guest{Name: "base", Disk: 20})
	fleet := machine.Own(func(context.Context) (guests.Hypervisor, error) { return behind{technology}, nil }, record.InProcess(), time.Now, nil, nil)
	ask(t, fleet, "machines.create", contract.CreateInput{Name: "dev", Image: "base"})
	ask(t, fleet, "machines.start", contract.NameInput{Name: "dev"})
	reach := machine.Guests{
		Pinned: func(context.Context, string) (string, error) { return *pin, nil },
		Dial: func(ctx context.Context, _, fingerprint string) (machine.Shell, error) {
			sh, err := dial.ReachGuest(ctx, *address, *user, fingerprint)
			if err != nil {
				return nil, err
			}
			return shell{sh}, nil
		},
	}
	in := func(words ...string) string {
		sh, err := dial.ReachGuest(ctx, *address, *user, *pin)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = sh.Close() }()
		ran, err := sh.Run(ctx, words, nil, 1<<20)
		if err != nil {
			t.Fatal(err)
		}
		return ran.Output
	}
	for _, step := range []struct {
		name, version, says string
		written             bool
		code                string
		program, before     string
	}{
		{"first written", "0.1.0", "0.1.0", true, "", "0.1.0", ""},
		{"an older one replaced", "0.2.0", "0.2.0", true, "", "0.2.0", "0.1.0"},
		{"this build's left as it is", "0.2.0", "0.2.0", false, "", "0.2.0", "0.1.0"},
		{"one that answers another version put back", "0.3.0", "0.2.9", false, string(contract.RolledBack.Code), "0.2.0", ""},
	} {
		got, err := fleet.Keep(ctx, "dev", reach, machine.Program{Bytes: script(step.says), Version: step.version})
		if code(err) != step.code || got.Written != step.written {
			t.Errorf("%s: Keep = %+v, %v; want written %v, code %q", step.name, got, err, step.written, step.code)
		}
		if program := in("cat", ".local/bin/spwn-next"); program != string(script(step.program)) {
			t.Errorf("%s: the program in place is %q", step.name, program)
		}
		want := ""
		if step.before != "" {
			want = string(script(step.before))
		}
		if before := in("sh", "-c", `cat "$1" 2>/dev/null || true`, "sh", ".local/bin/spwn-next.prev"); before != want {
			t.Errorf("%s: the copy before is %q; want %q", step.name, before, want)
		}
		if staged := in("sh", "-c", `[ -e "$1" ] && echo left || true`, "sh", ".local/bin/spwn-next.new"); staged != "" {
			t.Errorf("%s: a staged copy is left", step.name)
		}
	}
}
