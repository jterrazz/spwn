package ssh

import (
	"crypto/ed25519"
	"crypto/rand"
	"testing"

	"golang.org/x/crypto/ssh"
	"golang.org/x/crypto/ssh/agent"
)

// value: the method names of the two signed forms of a public key login:
// RFC 4252 §7's, and the host-bound one OpenSSH 8.9 and later signs with a
// server that offers it (PROTOCOL, publickey-hostbound-v00@openssh.com).
const (
	classic   = "publickey"
	hostBound = "publickey-hostbound-v00@openssh.com"
)

// value: the fields an ssh client asks an agent to sign for a login, in
// their order on the wire (RFC 4252 §7).
type fields struct {
	Session   string
	Request   byte
	User      string
	Service   string
	Method    string
	Signed    byte
	Algorithm string
	Key       []byte
}

func fieldsOf(key ssh.PublicKey, session, method string) fields {
	return fields{session, msgUserAuthRequest, "jterrazz", "ssh-connection", method, 1, key.Type(), key.Marshal()}
}

// value: one more string after a request's fields, as the host-bound form
// carries the server's host key.
func with(request, field []byte) []byte {
	return append(request, ssh.Marshal(struct{ Field []byte }{field})...)
}

// value: the data of a classic login of key on the session of that id.
func login(key ssh.PublicKey, session string) []byte {
	return ssh.Marshal(fieldsOf(key, session, classic))
}

// value: the data of a host-bound login of key on the session of that id,
// to the server of that host key.
func hostBoundLogin(key ssh.PublicKey, session string, host ssh.PublicKey) []byte {
	return with(ssh.Marshal(fieldsOf(key, session, hostBound)), host.Marshal())
}

func hostKey(t *testing.T) ssh.Signer {
	t.Helper()
	_, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	host, err := ssh.NewSignerFromKey(private)
	if err != nil {
		t.Fatal(err)
	}
	return host
}

// value: a session-bind request for the session of that id, signed by
// that host key.
func binding(t *testing.T, host ssh.Signer, session string, forwarding bool) []byte {
	t.Helper()
	sig, err := host.Sign(rand.Reader, []byte(session))
	if err != nil {
		t.Fatal(err)
	}
	return ssh.Marshal(struct {
		HostKey    []byte
		SessionID  []byte
		Signature  []byte
		Forwarding bool
	}{host.PublicKey().Marshal(), []byte(session), ssh.Marshal(sig), forwarding})
}

func deviceOf(t *testing.T, c agent.ExtendedAgent) *agent.Key {
	t.Helper()
	keys, err := c.List()
	if err != nil || len(keys) == 0 {
		t.Fatalf("List = %v, %v", keys, err)
	}
	return keys[0]
}

func TestTheAgentSignsALoginAndNothingElse(t *testing.T) {
	key := &deviceKey{}
	c := served(t, NewAgent(key, nil))
	device := deviceOf(t, c)
	if _, err := c.Sign(device, login(device, "session-1")); err != nil {
		t.Fatalf("a login was refused: %v", err)
	}
	seal := []byte("spwn-device-book/v1\nmac-mini\nAAAA\nlaptop\nssh-ed25519 AAAA\npipe\n2026-11-26T10:00:00Z")
	sshsig := append([]byte("SSHSIG"), ssh.Marshal(struct{ Namespace, Reserved, Hash string }{"file", "", "sha512"})...)
	_, other, _ := ed25519.GenerateKey(rand.Reader)
	otherKey, _ := ssh.NewSignerFromKey(other)
	trailing := append(login(device, "session-1"), 0)
	asLogin := login(device, "session-1")
	asLogin[len("session-1")+4] = 51
	refused := map[string][]byte{
		"a device book seal":           seal,
		"an SSHSIG blob":               sshsig,
		"random bytes":                 []byte{0x9f, 0x00, 0x13, 0x37, 0x42},
		"a login of another key":       login(otherKey.PublicKey(), "session-1"),
		"a login with a byte left":     trailing,
		"another message than a login": asLogin,
	}
	for name, data := range refused {
		t.Run(name, func(t *testing.T) {
			if _, err := c.Sign(device, data); err == nil {
				t.Fatal("signed data that is no login of this key")
			}
		})
	}
	if key.signed != 1 {
		t.Fatalf("the device key signed %d times; want the login alone", key.signed)
	}
}

func TestTheAgentSignsAHostBoundLogin(t *testing.T) {
	key := &deviceKey{}
	c := served(t, NewAgent(key, nil))
	device := deviceOf(t, c)
	data := hostBoundLogin(device, "session-1", hostKey(t).PublicKey())
	sig, err := c.Sign(device, data)
	if err != nil {
		t.Fatalf("a host-bound login was refused: %v", err)
	}
	if err := device.Verify(data, sig); err != nil {
		t.Fatalf("the signature does not verify over the host-bound login: %v", err)
	}
	if key.signed != 1 {
		t.Fatalf("the device key signed %d times; want once", key.signed)
	}
}

func TestTheAgentRelaysAHostBoundLoginOfAnotherKey(t *testing.T) {
	relay, theirs := upstream(t)
	key := &deviceKey{}
	c := served(t, NewAgent(key, relay))
	data := hostBoundLogin(theirs, "session-1", hostKey(t).PublicKey())
	sig, err := c.Sign(theirs, data)
	if err != nil {
		t.Fatalf("a relayed host-bound login was refused: %v", err)
	}
	if err := theirs.Verify(data, sig); err != nil {
		t.Fatalf("the relayed signature does not verify: %v", err)
	}
	if key.signed != 0 {
		t.Fatalf("the device key signed for another key %d times", key.signed)
	}
}

func TestTheAgentRefusesEveryOtherShapeOfALogin(t *testing.T) {
	key := &deviceKey{}
	c := served(t, NewAgent(key, nil))
	device := deviceOf(t, c)
	host := hostKey(t).PublicKey().Marshal()
	_, other, _ := ed25519.GenerateKey(rand.Reader)
	otherKey, _ := ssh.NewSignerFromKey(other)
	refused := map[string][]byte{
		"the host-bound method with no host key":      ssh.Marshal(fieldsOf(device, "session-1", hostBound)),
		"a classic login with a host key after it":    with(login(device, "session-1"), host),
		"a host-bound login with a byte left":         append(hostBoundLogin(device, "session-1", hostKey(t).PublicKey()), 0),
		"a host-bound login with a second host key":   with(with(ssh.Marshal(fieldsOf(device, "session-1", hostBound)), host), host),
		"a host key that is no key":                   with(ssh.Marshal(fieldsOf(device, "session-1", hostBound)), []byte("a file's content")),
		"an empty host key":                           with(ssh.Marshal(fieldsOf(device, "session-1", hostBound)), nil),
		"a host key with bytes after it in its field": with(ssh.Marshal(fieldsOf(device, "session-1", hostBound)), append(host, 0)),
		"a host key cut short":                        with(ssh.Marshal(fieldsOf(device, "session-1", hostBound)), host[:len(host)-1]),
		"a host key field longer than the data":       append(ssh.Marshal(fieldsOf(device, "session-1", hostBound)), 0, 0, 0, 51, 'x'),
		"a host key that is not a string":             append(ssh.Marshal(fieldsOf(device, "session-1", hostBound)), host...),
	}
	for _, method := range []string{classic, hostBound} {
		shape := func(change func(*fields)) []byte {
			f := fieldsOf(device, "session-1", method)
			change(&f)
			if method == hostBound {
				return with(ssh.Marshal(f), host)
			}
			return ssh.Marshal(f)
		}
		refused[method+": another layer"] = shape(func(f *fields) { f.Service = "ssh-userauth" })
		refused[method+": not signed"] = shape(func(f *fields) { f.Signed = 0 })
		refused[method+": a signed byte that is not 1"] = shape(func(f *fields) { f.Signed = 2 })
		refused[method+": the key of another"] = shape(func(f *fields) { f.Key = otherKey.PublicKey().Marshal() })
		refused[method+": no session id"] = shape(func(f *fields) { f.Session = "" })
		refused[method+": another message"] = shape(func(f *fields) { f.Request = 51 })
	}
	for _, method := range []string{
		"none", "password", "hostbased", "keyboard-interactive", "Publickey", "publickey ",
		"publickey-hostbound@openssh.com", "publickey-hostbound-v01@openssh.com", "publickey-hostbound-v00@openssh.com ",
	} {
		refused["the method "+method] = ssh.Marshal(fieldsOf(device, "session-1", method))
		refused["the method "+method+", with a host key"] = with(ssh.Marshal(fieldsOf(device, "session-1", method)), host)
	}
	for name, data := range refused {
		t.Run(name, func(t *testing.T) {
			if _, err := c.Sign(device, data); err == nil {
				t.Fatal("signed data that is no login of this key")
			}
		})
	}
	if key.signed != 0 {
		t.Fatalf("the device key signed %d times; want none", key.signed)
	}
}

func TestAConnectionBoundToAForwardedSessionSignsNothing(t *testing.T) {
	c := served(t, NewAgent(&deviceKey{}, nil))
	device := deviceOf(t, c)
	host := hostKey(t)
	if _, err := c.Extension(sessionBind, binding(t, host, "session-1", true)); err != nil {
		t.Fatalf("the binding was refused: %v", err)
	}
	if _, err := c.Sign(device, login(device, "session-1")); err == nil {
		t.Fatal("a forwarded connection signed a login")
	}
	if _, err := c.Sign(device, hostBoundLogin(device, "session-1", host.PublicKey())); err == nil {
		t.Fatal("a forwarded connection signed a host-bound login")
	}
}

func TestAConnectionBoundToItsOwnSessionSignsItsLoginsAsBefore(t *testing.T) {
	c := served(t, NewAgent(&deviceKey{}, nil))
	device := deviceOf(t, c)
	if _, err := c.Extension(sessionBind, binding(t, hostKey(t), "session-1", false)); err != nil {
		t.Fatalf("the binding was refused: %v", err)
	}
	if _, err := c.Sign(device, login(device, "session-1")); err != nil {
		t.Fatalf("a login of the bound session was refused: %v", err)
	}
	if _, err := c.Sign(device, login(device, "session-2")); err == nil {
		t.Fatal("signed a login of a session the connection was never bound to")
	}
}

func TestABoundConnectionSignsAHostBoundLoginToTheHostItWasBoundWithAlone(t *testing.T) {
	key := &deviceKey{}
	c := served(t, NewAgent(key, nil))
	device := deviceOf(t, c)
	first, second, stranger := hostKey(t), hostKey(t), hostKey(t)
	if _, err := c.Extension(sessionBind, binding(t, first, "session-1", false)); err != nil {
		t.Fatalf("the first binding was refused: %v", err)
	}
	if _, err := c.Extension(sessionBind, binding(t, second, "session-2", false)); err != nil {
		t.Fatalf("the second binding was refused: %v", err)
	}
	if _, err := c.Sign(device, hostBoundLogin(device, "session-1", first.PublicKey())); err != nil {
		t.Fatalf("a host-bound login of the bound session, to its host, was refused: %v", err)
	}
	if _, err := c.Sign(device, hostBoundLogin(device, "session-2", second.PublicKey())); err != nil {
		t.Fatalf("a host-bound login of the second bound session, to its host, was refused: %v", err)
	}
	refused := map[string][]byte{
		"a host the connection never bound":          hostBoundLogin(device, "session-1", stranger.PublicKey()),
		"the host another session was bound with":    hostBoundLogin(device, "session-1", second.PublicKey()),
		"a session the connection never bound":       hostBoundLogin(device, "session-3", first.PublicKey()),
		"a bound host on the session of another one": hostBoundLogin(device, "session-2", first.PublicKey()),
	}
	for name, data := range refused {
		t.Run(name, func(t *testing.T) {
			if _, err := c.Sign(device, data); err == nil {
				t.Fatal("signed a host-bound login the connection's bindings do not carry")
			}
		})
	}
	if key.signed != 2 {
		t.Fatalf("the device key signed %d times; want the two bound logins alone", key.signed)
	}
}

func TestABindingWhoseSignatureFailsIsRefused(t *testing.T) {
	c := served(t, NewAgent(&deviceKey{}, nil))
	forged := binding(t, hostKey(t), "session-1", false)
	forged[len(forged)-2] ^= 0xff
	if _, err := c.Extension(sessionBind, forged); err == nil {
		t.Fatal("kept a binding whose host signature does not verify")
	}
	if _, err := c.Extension("another@openssh.com", nil); err == nil {
		t.Fatal("answered an extension it does not know")
	}
}
