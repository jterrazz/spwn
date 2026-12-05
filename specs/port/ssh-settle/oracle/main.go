// value: the Go end of lot T0-SSH's harness: the frozen link at c4ea7bd6c driven as a door, a dial or an agent's client, so
// that the TypeScript end on ssh2 meets the oracle itself on the loopback. A module of its own, outside the oracle's
// module and its rules; deleted with the harness when T1-LINK lands.
package main

import (
	"context"
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/pem"
	"errors"
	"flag"
	"fmt"
	"net"
	"os"
	"strings"
	"time"

	"golang.org/x/crypto/ssh"
	"golang.org/x/crypto/ssh/agent"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/kernel/channel"
)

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

func load(file string) (*enclave, error) {
	raw, err := os.ReadFile(file)
	if err != nil {
		return nil, err
	}
	block, _ := pem.Decode(raw)
	if block == nil {
		return nil, fmt.Errorf("%s holds no PEM block", file)
	}
	private, err := x509.ParseECPrivateKey(block.Bytes)
	if err != nil {
		return nil, err
	}
	public, err := ssh.NewPublicKey(&private.PublicKey)
	if err != nil {
		return nil, err
	}
	return &enclave{private: private, line: strings.TrimSpace(string(ssh.MarshalAuthorizedKey(public)))}, nil
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: oracle door|dial|agent ...")
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "door":
		err = door(os.Args[2:])
	case "dial":
		err = dial(os.Args[2:])
	case "agent":
		err = agentCases(os.Args[2:])
	case "keygen":
		err = keygen(os.Args[2])
	default:
		err = errors.New("no mode " + os.Args[1])
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

// value: a P-256 key made by Go for the run, in the SEC1 PEM x509 reads back on every system (the PEM of macOS's
// ssh-keygen names its curve in a form Go refuses), beside its public line and its print.
func keygen(file string) error {
	private, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return err
	}
	der, err := x509.MarshalECPrivateKey(private)
	if err != nil {
		return err
	}
	public, err := ssh.NewPublicKey(&private.PublicKey)
	if err != nil {
		return err
	}
	line := strings.TrimSpace(string(ssh.MarshalAuthorizedKey(public)))
	for name, text := range map[string]string{
		file:            string(pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: der})),
		file + ".line":  line + "\n",
		file + ".print": ssh.FingerprintSHA256(public) + "\n",
	} {
		if err := os.WriteFile(name, []byte(text), 0o600); err != nil {
			return err
		}
	}
	return nil
}

// value: the Go door on the address, trusting the one line given; every connection is answered until killed.
func door(args []string) error {
	flags := flag.NewFlagSet("door", flag.ContinueOnError)
	address := flags.String("address", "", "")
	file := flags.String("key", "", "")
	trust := flags.String("trust", "", "")
	if err := flags.Parse(args); err != nil {
		return err
	}
	key, err := load(*file)
	if err != nil {
		return err
	}
	l := link.Compose(link.Given{
		Build: channel.Build{Version: "0.0.0"},
		Recognize: func(_ context.Context, line string) (devices.Row, error) {
			if line != *trust {
				return devices.Row{}, errors.New("a key the book never paired")
			}
			return devices.Row{Name: "typescript"}, nil
		},
		Own:   key.own,
		Sign:  key.sign,
		Broke: func(err error) { fmt.Fprintln(os.Stderr, "broke:", err) },
	})
	fmt.Println("listening", *address)
	return l.Open(context.Background(), *address)
}

// value: the Go dial to a door at the address, pinned to the fingerprint given; says how far it went.
func dial(args []string) error {
	flags := flag.NewFlagSet("dial", flag.ContinueOnError)
	address := flags.String("address", "", "")
	file := flags.String("key", "", "")
	fingerprint := flags.String("fingerprint", "", "")
	if err := flags.Parse(args); err != nil {
		return err
	}
	key, err := load(*file)
	if err != nil {
		return err
	}
	l := link.Compose(link.Given{
		Build:     channel.Build{Version: "0.0.0"},
		Recognize: func(context.Context, string) (devices.Row, error) { return devices.Row{Name: "far"}, nil },
		Named: func(context.Context, string) (devices.Row, error) {
			return devices.Row{Name: "far", Fingerprint: *fingerprint}, nil
		},
		Own:  key.own,
		Sign: key.sign,
	})
	began := time.Now()
	_, err = l.Reach(context.Background(), "far", *address)
	fmt.Printf("dial: %v after %s, %d signatures\n", err, time.Since(began).Round(100*time.Millisecond), key.signed)
	return nil
}

// value: the cases of `core/engine/link/specs/agent_test.go:81-196`, asked of the agent served at the socket by
// x/crypto's own agent client; one line per case, and the count of the cases that failed as the exit.
func agentCases(args []string) error {
	flags := flag.NewFlagSet("agent", flag.ContinueOnError)
	socket := flags.String("socket", "", "")
	guestFile := flags.String("guest", "", "")
	deviceLine := flags.String("device", "", "")
	if err := flags.Parse(args); err != nil {
		return err
	}
	raw, err := os.ReadFile(*guestFile)
	if err != nil {
		return err
	}
	guest, err := ssh.ParsePrivateKey(raw)
	if err != nil {
		return err
	}
	_, strangerKey, _ := ed25519.GenerateKey(rand.Reader)
	stranger, _ := ssh.NewSignerFromKey(strangerKey)
	session, other := []byte("the session of this login"), []byte("another session")
	failed := 0
	check := func(name string, ok bool, detail string) {
		if ok {
			fmt.Println("ok   " + name)
			return
		}
		failed++
		fmt.Printf("FAIL %s: %s\n", name, detail)
	}
	open := func() (agent.ExtendedAgent, ssh.PublicKey, func()) {
		conn, err := net.Dial("unix", *socket)
		if err != nil {
			panic(err)
		}
		_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
		client := agent.NewClient(conn)
		keys, err := client.List()
		if err != nil || len(keys) != 1 || strings.Fields(keys[0].String())[1] != strings.Fields(*deviceLine)[1] {
			panic(fmt.Sprintf("the agent listed %v (%v)", keys, err))
		}
		public, _ := ssh.ParsePublicKey(keys[0].Blob)
		return client, public, func() { _ = conn.Close() }
	}
	{
		client, device, done := open()
		_, err := client.Extension("session-bind@openssh.com", binding(guest, session, false))
		signature, err2 := client.Sign(device, login(session, device))
		check("a login bound to a pinned guest is signed by the device key", err == nil && err2 == nil && device.Verify(login(session, device), signature) == nil, fmt.Sprint(err, err2))
		done()
	}
	{
		client, device, done := open()
		_, err := client.Extension("session-bind@openssh.com", binding(guest, session, false))
		data := hostbound(session, device, guest.PublicKey())
		signature, err2 := client.Sign(device, data)
		check("a login bound to the host of a pinned guest is signed by the device key", err == nil && err2 == nil && device.Verify(data, signature) == nil, fmt.Sprint(err, err2))
		done()
	}
	forged := func() []byte {
		var b struct {
			HostKey, SessionID, Signature []byte
			Forwarding                    bool
		}
		_ = ssh.Unmarshal(binding(guest, other, false), &b)
		b.SessionID = session
		return ssh.Marshal(b)
	}
	for _, c := range []struct {
		name string
		bind []byte
		data func(device ssh.PublicKey) []byte
	}{
		{"no binding", nil, func(d ssh.PublicKey) []byte { return login(session, d) }},
		{"a binding the host key did not sign", forged(), func(d ssh.PublicKey) []byte { return login(session, d) }},
		{"a host key not pinned", binding(stranger, session, false), func(d ssh.PublicKey) []byte { return login(session, d) }},
		{"a forwarded binding", binding(guest, session, true), func(d ssh.PublicKey) []byte { return login(session, d) }},
		{"a login for another session", binding(guest, session, false), func(d ssh.PublicKey) []byte { return login(other, d) }},
		{"a signature of a file", binding(guest, session, false), func(ssh.PublicKey) []byte { return []byte("SSHSIG\x00\x00\x00\x04file") }},
		{"a login with bytes after it", binding(guest, session, false), func(d ssh.PublicKey) []byte { return append(login(session, d), 0) }},
		{"a login bound to a host other than the session's", binding(guest, session, false), func(d ssh.PublicKey) []byte { return hostbound(session, d, stranger.PublicKey()) }},
		{"a login bound to a host with bytes after it", binding(guest, session, false), func(d ssh.PublicKey) []byte { return append(hostbound(session, d, guest.PublicKey()), 0) }},
	} {
		client, device, done := open()
		if c.bind != nil {
			_, _ = client.Extension("session-bind@openssh.com", c.bind)
		}
		signature, err := client.Sign(device, c.data(device))
		check(c.name+" is refused", err != nil && signature == nil, fmt.Sprint("signed: ", err))
		done()
	}
	{
		client, device, done := open()
		_, err := client.Extension("session-bind@openssh.com", binding(stranger, other, false))
		_, _ = client.Extension("session-bind@openssh.com", binding(guest, session, false))
		_, err2 := client.Sign(device, login(session, device))
		check("a binding refused leaves the connection signing nothing", err != nil && err2 != nil, fmt.Sprint(err, err2))
		done()
	}
	{
		client, device, done := open()
		_, private, _ := ed25519.GenerateKey(rand.Reader)
		for name, err := range map[string]error{
			"add":        client.Add(agent.AddedKey{PrivateKey: private}),
			"remove":     client.Remove(device),
			"remove all": client.RemoveAll(),
			"lock":       client.Lock([]byte("x")),
			"unlock":     client.Unlock([]byte("x")),
		} {
			check("no key is changed: "+name, err != nil, "accepted")
		}
		_, err := client.Extension("query", nil)
		check("no extension but the session binding", err != nil, "answered")
		done()
	}
	if failed > 0 {
		return fmt.Errorf("%d of the agent's cases failed", failed)
	}
	fmt.Println("PASS")
	return nil
}

func binding(host ssh.Signer, session []byte, forwarded bool) []byte {
	signature, err := host.Sign(rand.Reader, session)
	if err != nil {
		panic(err)
	}
	return ssh.Marshal(struct {
		HostKey    []byte
		SessionID  []byte
		Signature  []byte
		Forwarding bool
	}{host.PublicKey().Marshal(), session, ssh.Marshal(signature), forwarded})
}

func login(session []byte, key ssh.PublicKey) []byte {
	return ssh.Marshal(struct {
		Session []byte
		Request byte
		User    string
		Service string
		Method  string
		Signed  bool
		Format  string
		Blob    []byte
	}{session, 50, "admin", "ssh-connection", "publickey", true, key.Type(), key.Marshal()})
}

func hostbound(session []byte, key ssh.PublicKey, host ssh.PublicKey) []byte {
	return ssh.Marshal(struct {
		Session []byte
		Request byte
		User    string
		Service string
		Method  string
		Signed  bool
		Format  string
		Blob    []byte
		Host    []byte
	}{session, 50, "admin", "ssh-connection", "publickey-hostbound-v00@openssh.com", true, key.Type(), key.Marshal(), host.Marshal()})
}
