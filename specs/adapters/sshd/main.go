package main

import (
	"context"
	"crypto/ecdsa"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"encoding/pem"
	"errors"
	"flag"
	"fmt"
	"net"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"time"

	"spwn.sh/core/engine/link"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	machine "spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/contract"
)

// value: how the run is started: by `story.sh` alone, on a Linux bench, against the sshd of a throwaway container it
// stood on the loopback, with a device key made for the run; never on a Mac, never beside an ssh agent.
const usage = `usage:
  make sshd-story
  go run ./specs/adapters/sshd -address 127.0.0.1:<port> -user <user> -pin SHA256:<print> -host <host key, public line> -key <device key, PEM>`

func main() {
	if err := attest(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

// value: the sshd the run dials, as `story.sh` stands it: its address, the user it lets in, the print of its ed25519
// host key and its public line, which the container prints as a guest prints it over the hypervisor's channel, and
// the device key it was given, a P-256 key in PEM.
type given struct {
	address, user, pin, host, key string
}

func attest(args []string) error {
	flags := flag.NewFlagSet("sshd", flag.ContinueOnError)
	var g given
	flags.StringVar(&g.address, "address", "", "the address of the sshd, on the loopback")
	flags.StringVar(&g.user, "user", "", "the user it lets in")
	flags.StringVar(&g.pin, "pin", "", "the SHA256 print of its host key")
	flags.StringVar(&g.host, "host", "", "the public line of its host key")
	flags.StringVar(&g.key, "key", "", "the device key it trusts, in PEM")
	if err := flags.Parse(args); err != nil || flags.NArg() != 0 || g.address == "" || g.user == "" || g.pin == "" || g.host == "" || g.key == "" {
		return errors.New(usage)
	}
	if err := admitted(g.address, runtime.GOOS, os.Getenv("SSH_AUTH_SOCK")); err != nil {
		return err
	}
	dial, key, err := dialer(g.key)
	if err != nil {
		return err
	}
	r := &run{ctx: context.Background(), given: g, dial: dial, key: key}
	r.reached()
	r.kept()
	r.owners()
	if r.failed > 0 {
		return fmt.Errorf("%d of the checks failed", r.failed)
	}
	fmt.Println("PASS")
	return nil
}

// invariant: the run dials only an sshd on the loopback, from a computer that is not a Mac, with no ssh agent in its
// environment: the throwaway container `story.sh` stood is the only server it may reach, and no key but the one made
// for the run is ever offered.
func admitted(address, system, agent string) error {
	host, _, err := net.SplitHostPort(address)
	switch {
	case err != nil:
		return fmt.Errorf("%s is no address: %w", address, err)
	case !net.ParseIP(host).IsLoopback():
		return fmt.Errorf("%s is not on the loopback: the story dials its throwaway container alone", address)
	case system == "darwin":
		return errors.New("refused on a Mac: the story runs on a Linux bench, in a throwaway container")
	case agent != "":
		return errors.New("refused beside an ssh agent: unset SSH_AUTH_SOCK, the story offers its own device key alone")
	}
	return nil
}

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

func dialer(file string) (link.Link, *enclave, error) {
	raw, err := os.ReadFile(file)
	if err != nil {
		return link.Link{}, nil, err
	}
	block, _ := pem.Decode(raw)
	if block == nil {
		return link.Link{}, nil, fmt.Errorf("%s holds no PEM block", file)
	}
	private, err := x509.ParseECPrivateKey(block.Bytes)
	if err != nil {
		return link.Link{}, nil, err
	}
	line, err := authorized(&private.PublicKey)
	if err != nil {
		return link.Link{}, nil, err
	}
	key := &enclave{private: private, line: line}
	return link.Compose(link.Given{Build: channel.Build{Version: "0.0.0"}, Own: key.own, Sign: key.sign}), key, nil
}

// value: the public key as a line of `authorized_keys` writes it, with no comment.
func authorized(public *ecdsa.PublicKey) (string, error) {
	point, err := public.Bytes()
	if err != nil {
		return "", err
	}
	var blob []byte
	for _, field := range [][]byte{[]byte("ecdsa-sha2-nistp256"), []byte("nistp256"), point} {
		blob = binary.BigEndian.AppendUint32(blob, uint32(len(field)))
		blob = append(blob, field...)
	}
	return "ecdsa-sha2-nistp256 " + base64.StdEncoding.EncodeToString(blob), nil
}

// value: one run of the story: what it dials with, and how many of its checks failed.
type run struct {
	ctx    context.Context
	given  given
	dial   link.Link
	key    *enclave
	failed int
}

func (r *run) check(name string, ok bool, format string, args ...any) {
	if ok {
		fmt.Println("ok   " + name)
		return
	}
	r.failed++
	fmt.Printf("FAIL %s: %s\n", name, fmt.Sprintf(format, args...))
}

// invariant: a guest is dialed under the print of its pinned ed25519 host key alone, nothing signed before it is
// proved; a command's words reach it as the same words, whatever a shell would read in them; what a command prints past
// the bound is kept to the bound; a command cut by its context ends at once with what it printed before.
func (r *run) reached() {
	sh, err := r.dial.ReachGuest(r.ctx, r.given.address, r.given.user, "SHA256:"+strings.Repeat("A", 43))
	r.check("a print not the sshd's is refused before any signature", sh == nil && err != nil && r.key.signed == 0, "%v, %d signatures", err, r.key.signed)
	sh, err = r.dial.ReachGuest(r.ctx, r.given.address, r.given.user, r.given.pin)
	if err != nil {
		r.check("the pinned print lets the device key in", false, "%v", err)
		return
	}
	r.check("the pinned print lets the device key in", r.key.signed > 0, "nothing was signed")
	defer func() { _ = sh.Close() }()
	words := "a'b; echo pwned $(id) \"c\" `x` \\ *"
	ran, err := sh.Run(r.ctx, []string{"printf", "%s", words}, nil, 1<<20)
	r.check("a command's words reach the guest unchanged", err == nil && ran.Exit == 0 && ran.Output == words, "printf of %q answered %q, exit %d, %v", words, ran.Output, ran.Exit, err)
	ran, err = sh.Run(r.ctx, []string{"head", "-c", "100000", "/dev/zero"}, nil, 1000)
	r.check("output past the bound is kept to the bound", err == nil && len(ran.Output) == 1000, "kept %d bytes, %v", len(ran.Output), err)
	cut, cancel := context.WithTimeout(r.ctx, 2*time.Second)
	began := time.Now()
	ran, err = sh.Run(cut, []string{"sh", "-c", "echo before; sleep 30"}, nil, 1<<20)
	took := time.Since(began)
	cancel()
	r.check("a command cut by its context ends at once with what it printed", err != nil && ran.Output == "before\n" && took < 5*time.Second, "answered %q, %v, after %s", ran.Output, err, took)
}

// invariant: the owner's own OpenSSH reaches a guest through the agent the engine serves, on the options of the block
// Spwn keeps for it: the agent signs a login bound to a host key pinned for a machine of this Mac alone. A login to an
// sshd whose host key no record pins is refused before any signature, though his ssh holds it in its known hosts; a
// command's exit is ssh's own.
func (r *run) owners() {
	folder, err := os.MkdirTemp("", "owner")
	if err != nil {
		r.check("the owner's ssh has a folder of its own", false, "%v", err)
		return
	}
	defer func() { _ = os.RemoveAll(folder) }()
	host, port, _ := net.SplitHostPort(r.given.address)
	hostKey := strings.Join(strings.Fields(r.given.host)[:2], " ")
	files := map[string]string{
		"device.pub":  r.key.line + "\n",
		"known_hosts": "[" + host + "]:" + port + " " + hostKey + "\n",
	}
	for name, text := range files {
		if err := os.WriteFile(folder+"/"+name, []byte(text), 0o600); err != nil {
			r.check("the owner's ssh files are written", false, "%v", err)
			return
		}
	}
	for _, step := range []struct {
		name   string
		pinned bool
		words  []string
		exit   int
		signed bool
	}{
		{"a login to the pinned host through the agent answers", true, []string{"true"}, 0, true},
		{"a command's exit passes through ssh", true, []string{"sh -c 'exit 7'"}, 7, true},
		{"a login to a host no record pins is refused before any signature", false, []string{"true"}, 255, false},
	} {
		before := r.key.signed
		exit, said := r.agented(folder, host, port, func(_ context.Context, line string) bool { return step.pinned && line == hostKey }, step.words)
		r.check(step.name, exit == step.exit && (r.key.signed > before) == step.signed, "ssh exited %d, %d signatures; said %q", exit, r.key.signed-before, said)
	}
}

// value: the owner's own ssh run once through an agent served on a socket of the folder, on the options the block of
// his configuration names, with nothing of his own read: what it exited and what it said.
func (r *run) agented(folder, host, port string, pinned func(ctx context.Context, line string) bool, words []string) (int, string) {
	socket := folder + "/agent.sock"
	_ = os.Remove(socket)
	listener, err := net.Listen("unix", socket)
	if err != nil {
		return -1, err.Error()
	}
	defer func() { _ = listener.Close() }()
	go func() {
		for {
			conn, err := listener.Accept()
			if err != nil {
				return
			}
			go func() {
				defer func() { _ = conn.Close() }()
				_ = r.dial.Agent(r.ctx, conn, pinned)
			}()
		}
	}()
	args := []string{"-F", "/dev/null", "-p", port, "-l", r.given.user,
		"-o", "IdentityAgent=" + socket, "-o", "IdentityFile=" + folder + "/device.pub", "-o", "IdentitiesOnly=yes",
		"-o", "PasswordAuthentication=no", "-o", "KbdInteractiveAuthentication=no", "-o", "BatchMode=yes",
		"-o", "UserKnownHostsFile=" + folder + "/known_hosts", "-o", "GlobalKnownHostsFile=none", "-o", "StrictHostKeyChecking=yes",
		"-o", "HostKeyAlgorithms=ssh-ed25519", "-o", "ForwardAgent=no", "-o", "UpdateHostKeys=no", "-T", host, "--"}
	command := exec.CommandContext(r.ctx, "/usr/bin/ssh", append(args, words...)...)
	command.Env = []string{"PATH=/usr/bin:/bin", "HOME=" + folder}
	said, err := command.CombinedOutput()
	var exited *exec.ExitError
	switch {
	case errors.As(err, &exited):
		return exited.ExitCode(), string(said)
	case err != nil:
		return -1, err.Error()
	}
	return 0, string(said)
}

// value: the shell of the link as the machine brick reads one.
type shell struct{ *link.Shell }

func (s shell) Run(ctx context.Context, words []string, input []byte) (machine.Said, error) {
	ran, err := s.Shell.Run(ctx, words, input, 1<<20)
	return machine.Said{Output: ran.Output, Errors: ran.Errors, Exit: ran.Exit}, err
}

// invariant: the program of this build is kept in the guest: written beside its place, summed by the guest, put in
// place with the one before kept as `.prev`, left as it is once there, and the one before put back when the new one
// does not answer its version.
func (r *run) kept() {
	hypervisor := held(r.given.host)
	fleet := machine.Own(func(context.Context) (guests.Hypervisor, error) { return hypervisor, nil }, record.InProcess(), time.Now, nil, nil, nil, nil, nil, nil, nil, nil)
	for _, asked := range []struct {
		name string
		in   any
	}{{"machines.create", contract.CreateInput{Name: "dev", Image: "base"}}, {"machines.start", contract.NameInput{Name: "dev"}}} {
		if err := ask(fleet, asked.name, asked.in); err != nil {
			r.check("the machine is made and started", false, "%s: %v", asked.name, err)
			return
		}
	}
	reach := machine.Guests{
		Pinned: func(context.Context, string) (string, error) { return r.given.pin, nil },
		Dial: func(ctx context.Context, _, fingerprint string) (machine.Shell, error) {
			sh, err := r.dial.ReachGuest(ctx, r.given.address, r.given.user, fingerprint)
			if err != nil {
				return nil, err
			}
			return shell{sh}, nil
		},
	}
	for _, step := range []struct {
		name, version, says string
		written             bool
		code                string
		program, before     string
	}{
		{"first written", "0.1.0", "0.1.0", true, "", "0.1.0", ""},
		{"an older one replaced, the one before kept", "0.2.0", "0.2.0", true, "", "0.2.0", "0.1.0"},
		{"this build's left as it is", "0.2.0", "0.2.0", false, "", "0.2.0", "0.1.0"},
		{"one that answers another version put back", "0.3.0", "0.2.9", false, string(contract.RolledBack.Code), "0.2.0", ""},
	} {
		got, err := fleet.Keep(r.ctx, "dev", reach, machine.Program{Bytes: script(step.says), Version: step.version})
		r.check(step.name+": the keep's answer", code(err) == step.code && got.Written == step.written, "Keep = %+v, %v; want written %v, code %q", got, err, step.written, step.code)
		program, err := r.in("cat", ".local/bin/spwn-next")
		r.check(step.name+": the program in place", err == nil && program == string(script(step.program)), "%q, %v", program, err)
		want := ""
		if step.before != "" {
			want = string(script(step.before))
		}
		before, err := r.in("sh", "-c", `cat "$1" 2>/dev/null || true`, "sh", ".local/bin/spwn-next.prev")
		r.check(step.name+": the copy before", err == nil && before == want, "%q, %v; want %q", before, err, want)
		staged, err := r.in("sh", "-c", `[ -e "$1" ] && echo left || true`, "sh", ".local/bin/spwn-next.new")
		r.check(step.name+": no staged copy left", err == nil && staged == "", "%q, %v", staged, err)
	}
}

func (r *run) in(words ...string) (string, error) {
	sh, err := r.dial.ReachGuest(r.ctx, r.given.address, r.given.user, r.given.pin)
	if err != nil {
		return "", err
	}
	defer func() { _ = sh.Close() }()
	ran, err := sh.Run(r.ctx, words, nil, 1<<20)
	return ran.Output, err
}

func ask(fleet machine.Fleet, name string, in any) error {
	raw, err := json.Marshal(in)
	if err != nil {
		return err
	}
	for _, handler := range fleet.Calls {
		if handler.Meta().Name == name {
			_, err := handler.Invoke(confirmation.Given(context.Background()), raw, nil)
			return err
		}
	}
	return fmt.Errorf("no call %s", name)
}

func code(err error) string {
	var known *failure.Error
	if errors.As(err, &known) {
		return string(known.Mode.Code)
	}
	return ""
}

func script(says string) []byte { return []byte("#!/bin/sh\necho " + says + "\n") }
