package door

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"io"
	"slices"
	"sync"

	"golang.org/x/crypto/ssh"
	"golang.org/x/crypto/ssh/agent"
)

// value: the comment the device key carries in the agent's list.
const agentComment = "spwn device key"

// value: the extension OpenSSH sends to bind an agent connection to the session it signs for (PROTOCOL.agent).
const sessionBind = "session-bind@openssh.com"

// value: the userauth request's byte, SSH_MSG_USERAUTH_REQUEST (RFC 4252).
const userAuthRequest = 50

var (
	errHoldsNoOther = errors.New("the agent of Spwn holds this Mac's device key alone, and changes for no one")
	errNotALogin    = errors.New("the agent of Spwn signs a login to a session it was bound to, and nothing else")
	errUnbound      = errors.New("the agent of Spwn signs nothing for a connection bound to no session")
	errRefusedBind  = errors.New("the agent of Spwn signs nothing for a connection once a binding was refused")
	errForwarded    = errors.New("the agent of Spwn signs nothing for a forwarded connection")
	errNotPinned    = errors.New("the agent of Spwn signs a login only to a machine of this Mac, under the host key pinned for it")
)

// invariant: the agent holds one key, this Mac's device key, and relays nothing: it never dials another agent, and no
// key is added, removed, locked or listed as a signer through it. It signs only the RFC 4252 publickey login of that
// key, and its login bound to the host, and only on a connection bound by `session-bind@openssh.com` to a session
// whose host key signed the binding, is an ed25519 key `pinned` says is the host key of a machine of this Mac, and is
// not forwarded; the login must be for a session the connection was bound to, and a login bound to the host must name
// the host key that session was bound by. A binding refused, for any of these, leaves the connection signing nothing
// more.
// So a process of this Mac's user can have it sign a login to a guest of this Mac alone, and a guest's forwarded agent
// signs nothing.
func Agent(ctx context.Context, conn io.ReadWriter, key Key, pinned func(ctx context.Context, hostKey string) bool) error {
	ring := &keyring{ctx: ctx, key: key, pinned: pinned}
	err := agent.ServeAgent(ring, conn)
	if errors.Is(err, io.EOF) {
		return nil
	}
	return err
}

type keyring struct {
	ctx    context.Context
	key    Key
	pinned func(ctx context.Context, hostKey string) bool

	mu      sync.Mutex
	bound   []bound
	refused error
}

// value: a session a connection was bound to, and the host key that signed it, as the wire writes it.
type bound struct {
	session []byte
	host    []byte
}

func (k *keyring) List() ([]*agent.Key, error) {
	own, err := k.key.signer(k.ctx, nil)
	if err != nil {
		return nil, err
	}
	public := own.PublicKey()
	return []*agent.Key{{Format: public.Type(), Blob: public.Marshal(), Comment: agentComment}}, nil
}

func (k *keyring) Sign(key ssh.PublicKey, data []byte) (*ssh.Signature, error) {
	return k.SignWithFlags(key, data, 0)
}

func (k *keyring) SignWithFlags(key ssh.PublicKey, data []byte, _ agent.SignatureFlags) (*ssh.Signature, error) {
	own, err := k.key.signer(k.ctx, nil)
	if err != nil {
		return nil, err
	}
	if !bytes.Equal(key.Marshal(), own.PublicKey().Marshal()) {
		return nil, errHoldsNoOther
	}
	if err := k.mayLogin(own.PublicKey(), data); err != nil {
		return nil, err
	}
	return own.Sign(nil, data)
}

func (k *keyring) binding() ([]bound, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	return slices.Clone(k.bound), k.refused
}

func (k *keyring) mayLogin(own ssh.PublicKey, data []byte) error {
	sessions, refused := k.binding()
	switch {
	case refused != nil:
		return refused
	case len(sessions) == 0:
		return errUnbound
	}
	session, host, ok := loginFor(own, data)
	if !ok || !slices.ContainsFunc(sessions, func(b bound) bool {
		return bytes.Equal(b.session, session) && (host == nil || bytes.Equal(b.host, host))
	}) {
		return errNotALogin
	}
	return nil
}

// invariant: a binding is kept only once the host key's signature over the session id verifies, the binding is not
// forwarded, and the host key is pinned for a machine of this Mac; any other extension is unsupported. A binding
// refused is kept as the connection's refusal.
func (k *keyring) Extension(kind string, contents []byte) ([]byte, error) {
	if kind != sessionBind {
		return nil, agent.ErrExtensionUnsupported
	}
	session, err := k.bind(contents)
	k.mu.Lock()
	defer k.mu.Unlock()
	if err != nil {
		if k.refused == nil {
			k.refused = err
		}
		return nil, err
	}
	k.bound = append(k.bound, session)
	return nil, nil
}

func (k *keyring) bind(contents []byte) (bound, error) {
	var bind struct {
		HostKey    []byte
		SessionID  []byte
		Signature  []byte
		Forwarding bool
	}
	if err := ssh.Unmarshal(contents, &bind); err != nil {
		return bound{}, errNotPinned
	}
	if bind.Forwarding {
		return bound{}, errForwarded
	}
	host, err := ssh.ParsePublicKey(bind.HostKey)
	if err != nil || host.Type() != ssh.KeyAlgoED25519 || len(bind.SessionID) == 0 {
		return bound{}, errNotPinned
	}
	var signature ssh.Signature
	if err := ssh.Unmarshal(bind.Signature, &signature); err != nil {
		return bound{}, errNotPinned
	}
	if err := host.Verify(bind.SessionID, &signature); err != nil {
		return bound{}, errNotPinned
	}
	if k.pinned == nil || !k.pinned(k.ctx, lineOf(host)) {
		return bound{}, errNotPinned
	}
	return bound{session: bytes.Clone(bind.SessionID), host: host.Marshal()}, nil
}

func (*keyring) Add(agent.AddedKey) error       { return errHoldsNoOther }
func (*keyring) Remove(ssh.PublicKey) error     { return errHoldsNoOther }
func (*keyring) RemoveAll() error               { return errHoldsNoOther }
func (*keyring) Lock([]byte) error              { return errHoldsNoOther }
func (*keyring) Unlock([]byte) error            { return errHoldsNoOther }
func (*keyring) Signers() ([]ssh.Signer, error) { return nil, errHoldsNoOther }

// value: the method of a publickey login bound to the host, which OpenSSH 8.9 and later asks an agent to sign once the
// server offers it: the RFC 4252 login, the host key it was bound to last (PROTOCOL, "publickey-hostbound").
const hostbound = "publickey-hostbound-v00@openssh.com"

// value: the session a message is the publickey login of key for, signed, to `ssh-connection`, and the host key it
// names when it is bound to the host, none for the RFC 4252 login; not ok when it is any other message.
func loginFor(key ssh.PublicKey, data []byte) ([]byte, []byte, bool) {
	r := reader{data}
	session, ok := r.text()
	if !ok || len(session) == 0 {
		return nil, nil, false
	}
	if b, ok := r.byte(); !ok || b != userAuthRequest {
		return nil, nil, false
	}
	_, okUser := r.text()
	service, okService := r.text()
	method, okMethod := r.text()
	signed, okSigned := r.byte()
	_, okAlgorithm := r.text()
	blob, okBlob := r.text()
	if !okUser || !okService || !okMethod || !okSigned || !okAlgorithm || !okBlob {
		return nil, nil, false
	}
	var host []byte
	if string(method) == hostbound {
		named, okHost := r.text()
		if !okHost || len(named) == 0 {
			return nil, nil, false
		}
		host = named
	} else if string(method) != "publickey" {
		return nil, nil, false
	}
	if len(r.rest) != 0 || string(service) != "ssh-connection" || signed != 1 || !bytes.Equal(blob, key.Marshal()) {
		return nil, nil, false
	}
	return session, host, true
}

type reader struct{ rest []byte }

func (r *reader) byte() (byte, bool) {
	if len(r.rest) < 1 {
		return 0, false
	}
	b := r.rest[0]
	r.rest = r.rest[1:]
	return b, true
}

func (r *reader) text() ([]byte, bool) {
	if len(r.rest) < 4 {
		return nil, false
	}
	n := uint64(binary.BigEndian.Uint32(r.rest))
	if n > uint64(len(r.rest)-4) {
		return nil, false
	}
	s := r.rest[4 : 4+n]
	r.rest = r.rest[4+n:]
	return s, true
}
