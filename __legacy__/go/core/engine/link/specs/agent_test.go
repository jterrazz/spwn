package specs

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"strings"
	"testing"

	"golang.org/x/crypto/ssh"
	"golang.org/x/crypto/ssh/agent"

	"spwn.sh/core/engine/link/specs/linktest"
)

// value: a host key of a guest, as its lockdown prints it, and its line as a record pins it.
func hostKey(t *testing.T) (ssh.Signer, string) {
	t.Helper()
	_, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	signer, err := ssh.NewSignerFromKey(private)
	if err != nil {
		t.Fatal(err)
	}
	return signer, strings.TrimSpace(string(ssh.MarshalAuthorizedKey(signer.PublicKey())))
}

// value: the binding OpenSSH sends an agent before a login: the host key, the session id, the host key's signature
// over it, and whether the connection is forwarded.
func binding(t *testing.T, host ssh.Signer, session []byte, forwarded bool) []byte {
	t.Helper()
	signature, err := host.Sign(rand.Reader, session)
	if err != nil {
		t.Fatal(err)
	}
	return ssh.Marshal(struct {
		HostKey    []byte
		SessionID  []byte
		Signature  []byte
		Forwarding bool
	}{host.PublicKey().Marshal(), session, ssh.Marshal(signature), forwarded})
}

// value: the RFC 4252 publickey login of key, for a session, as a client asks an agent to sign it.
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

// value: the login OpenSSH 8.9 and later asks an agent to sign once the server offers it: the publickey login bound to
// the host, the host key it was bound to last.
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

// invariant: the agent holds this Mac's device key alone and signs a login to a session bound to the host key pinned
// for a machine of this Mac, and nothing else: no binding, a binding the host key did not sign, a host key not pinned,
// a forwarded binding, a login for another session, or any data that is not a login is refused, and the key signs
// nothing; and no key is added, removed or locked. That it never reaches the owner's own agent is W-04's: no code of
// the program names the variable that finds it.
func TestTheAgentSignsALoginToAPinnedGuestAloneAndRelaysNothing(t *testing.T) {
	ctx := context.Background()
	guest, pinnedLine := hostKey(t)
	stranger, _ := hostKey(t)
	pinned := func(_ context.Context, line string) bool { return line == pinnedLine }
	session, other := []byte("the session of this login"), []byte("another session")
	open := func(t *testing.T) (*linktest.Mac, agent.ExtendedAgent, ssh.PublicKey) {
		mac := linktest.New(t, "studio", "0.42.0")
		near, far := linktest.Pipe()
		go func() { _ = mac.Link.Agent(ctx, far, pinned) }()
		t.Cleanup(func() { _ = near.Close() })
		client := agent.NewClient(near)
		keys, err := client.List()
		if err != nil || len(keys) != 1 || keys[0].String() == "" || strings.Fields(keys[0].String())[1] != strings.Fields(mac.Line)[1] {
			t.Fatalf("the agent listed %v (%v); want this Mac's device key alone", keys, err)
		}
		public, err := ssh.ParsePublicKey(keys[0].Blob)
		if err != nil {
			t.Fatal(err)
		}
		return mac, client, public
	}

	t.Run("a login bound to a pinned guest is signed by the device key", func(t *testing.T) {
		mac, client, device := open(t)
		if _, err := client.Extension("session-bind@openssh.com", binding(t, guest, session, false)); err != nil {
			t.Fatalf("a binding to a pinned guest was refused: %v", err)
		}
		signature, err := client.Sign(device, login(session, device))
		if err != nil {
			t.Fatalf("a login to a pinned guest was refused: %v", err)
		}
		if err := device.Verify(login(session, device), signature); err != nil || mac.Key.Signed != 1 {
			t.Errorf("the signature does not verify under the device key (%v), or it signed %d times", err, mac.Key.Signed)
		}
	})

	t.Run("a login bound to the host of a pinned guest is signed by the device key", func(t *testing.T) {
		mac, client, device := open(t)
		if _, err := client.Extension("session-bind@openssh.com", binding(t, guest, session, false)); err != nil {
			t.Fatalf("a binding to a pinned guest was refused: %v", err)
		}
		data := hostbound(session, device, guest.PublicKey())
		signature, err := client.Sign(device, data)
		if err != nil {
			t.Fatalf("a login bound to a pinned guest's host was refused: %v", err)
		}
		if err := device.Verify(data, signature); err != nil || mac.Key.Signed != 1 {
			t.Errorf("the signature does not verify under the device key (%v), or it signed %d times", err, mac.Key.Signed)
		}
	})

	for _, c := range []struct {
		name string
		bind func(t *testing.T) []byte
		data func(device ssh.PublicKey) []byte
	}{
		{"no binding", nil, func(d ssh.PublicKey) []byte { return login(session, d) }},
		{"a binding the host key did not sign", func(t *testing.T) []byte {
			forged := binding(t, guest, other, false)
			var b struct {
				HostKey, SessionID, Signature []byte
				Forwarding                    bool
			}
			_ = ssh.Unmarshal(forged, &b)
			b.SessionID = session
			return ssh.Marshal(b)
		}, func(d ssh.PublicKey) []byte { return login(session, d) }},
		{"a host key not pinned", func(t *testing.T) []byte { return binding(t, stranger, session, false) }, func(d ssh.PublicKey) []byte { return login(session, d) }},
		{"a forwarded binding", func(t *testing.T) []byte { return binding(t, guest, session, true) }, func(d ssh.PublicKey) []byte { return login(session, d) }},
		{"a login for another session", func(t *testing.T) []byte { return binding(t, guest, session, false) }, func(d ssh.PublicKey) []byte { return login(other, d) }},
		{"a signature of a file", func(t *testing.T) []byte { return binding(t, guest, session, false) }, func(ssh.PublicKey) []byte { return []byte("SSHSIG\x00\x00\x00\x04file") }},
		{"a login with bytes after it", func(t *testing.T) []byte { return binding(t, guest, session, false) }, func(d ssh.PublicKey) []byte { return append(login(session, d), 0) }},
		{"a login bound to a host other than the session's", func(t *testing.T) []byte { return binding(t, guest, session, false) }, func(d ssh.PublicKey) []byte { return hostbound(session, d, stranger.PublicKey()) }},
		{"a login bound to a host with bytes after it", func(t *testing.T) []byte { return binding(t, guest, session, false) }, func(d ssh.PublicKey) []byte { return append(hostbound(session, d, guest.PublicKey()), 0) }},
	} {
		t.Run(c.name, func(t *testing.T) {
			mac, client, device := open(t)
			if c.bind != nil {
				_, _ = client.Extension("session-bind@openssh.com", c.bind(t))
			}
			if signature, err := client.Sign(device, c.data(device)); err == nil || signature != nil || mac.Key.Signed != 0 {
				t.Errorf("the agent signed (%v), %d times; want refused, nothing signed", err, mac.Key.Signed)
			}
		})
	}

	t.Run("a binding refused leaves the connection signing nothing", func(t *testing.T) {
		mac, client, device := open(t)
		if _, err := client.Extension("session-bind@openssh.com", binding(t, stranger, other, false)); err == nil {
			t.Fatal("a binding to a host key not pinned was kept")
		}
		_, _ = client.Extension("session-bind@openssh.com", binding(t, guest, session, false))
		if _, err := client.Sign(device, login(session, device)); err == nil || mac.Key.Signed != 0 {
			t.Errorf("the agent signed after a binding was refused: %v", err)
		}
	})

	t.Run("no key is added, removed or locked", func(t *testing.T) {
		_, client, device := open(t)
		_, private, _ := ed25519.GenerateKey(rand.Reader)
		for name, err := range map[string]error{
			"add":        client.Add(agent.AddedKey{PrivateKey: private}),
			"remove":     client.Remove(device),
			"remove all": client.RemoveAll(),
			"lock":       client.Lock([]byte("x")),
			"unlock":     client.Unlock([]byte("x")),
		} {
			if err == nil {
				t.Errorf("the agent accepted %s", name)
			}
		}
		if _, err := client.Extension("query", nil); err == nil {
			t.Error("the agent answered an extension other than the session binding")
		}
	})
}
