package fake

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"sync"
	"sync/atomic"
	"time"

	"spwn.sh/core/engine/device"
	"spwn.sh/core/engine/device/contract"
	"spwn.sh/core/kernel/record"
)

type clock struct{}

func (clock) Now() time.Time { return time.Date(2026, 11, 30, 6, 0, 0, 0, time.UTC) }

// value: the device brick of one Mac composed whole on fakes, for a proof of a neighbour: a key of its own, a book on
// a shelf of its own, an owner who accepts every ask, and its key's public line.
func Composed(families func() []string) (device.Device, string) {
	key := NewKey()
	line, err := key.Public(context.Background())
	if err != nil {
		panic(err)
	}
	return ComposedWith(key, families), line
}

// value: the device brick of one Mac composed whole on fakes, holding the key it is handed.
func ComposedWith(key *Key, families func() []string) device.Device {
	return device.Compose(device.Given{Shelf: record.InProcess(), Clock: clock{}, Families: families, Key: key, Presence: &Presence{Answer: device.Accepted}, Anchor: &Anchor{}})
}

// value: a device key held in the memory of the process, in place of a Secure Enclave: its public line, and a
// signature of what it is handed. Taken is false for a Mac with no enclave, and Breaks makes each signature panic, as
// an enclave whose driver fails.
type Key struct {
	private *ecdsa.PrivateKey
	Taken   bool
	Signed  int
	Breaks  atomic.Bool
}

func NewKey() *Key {
	private, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		panic(err)
	}
	return &Key{private: private, Taken: true}
}

func (k *Key) Public(context.Context) (string, error) {
	if !k.Taken {
		return "", contract.NoKey.Of("this Mac")
	}
	return Line(&k.private.PublicKey), nil
}

func (k *Key) Sign(_ context.Context, message []byte) ([]byte, error) {
	if !k.Taken {
		return nil, contract.NoKey.Of("this Mac")
	}
	if k.Breaks.Load() {
		panic("the enclave broke while it signed")
	}
	k.Signed++
	sum := sha256.Sum256(message)
	return ecdsa.SignASN1(rand.Reader, k.private, sum[:])
}

// value: the public key line of an enclave key, as a device that pairs by one writes it.
func Line(public *ecdsa.PublicKey) string {
	point, err := public.Bytes()
	if err != nil {
		panic(err)
	}
	blob := field(field(field(nil, []byte("ecdsa-sha2-nistp256")), []byte("nistp256")), point)
	return "ecdsa-sha2-nistp256 " + base64.StdEncoding.EncodeToString(blob)
}

// value: the public key line of a new ssh key, as a phone or a terminal writes it, with a comment.
func Device() string {
	point := make([]byte, 32)
	if _, err := rand.Read(point); err != nil {
		panic(err)
	}
	blob := field(field(nil, []byte("ssh-ed25519")), point)
	return "ssh-ed25519 " + base64.StdEncoding.EncodeToString(blob) + " owner@phone"
}

func field(out, value []byte) []byte {
	out = binary.BigEndian.AppendUint32(out, uint32(len(value)))
	return append(out, value...)
}

// value: the sheet that asks the owner at this Mac, answering what it is told to, and keeping each reason it showed.
type Presence struct {
	mu      sync.Mutex
	Answer  device.Answer
	Reasons []string
}

func (p *Presence) Ask(_ context.Context, reason string) device.Answer {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.Reasons = append(p.Reasons, reason)
	return p.Answer
}

// value: the keychain item of the head, held in the memory of the process: locked, it answers an error, never no
// head; Writes counts every head written.
type Anchor struct {
	mu     sync.Mutex
	head   device.Head
	kept   bool
	Locked bool
	// value: the keychain refuses the read alone, as one unlocked between a read and the write that follows it.
	Unreadable bool
	Writes     int
	// value: what happens at each write, before the head is kept: a proof that reads the memory then.
	OnWrite func()
}

func (a *Anchor) Read(context.Context) (device.Head, bool, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.Locked || a.Unreadable {
		return device.Head{}, false, contract.Unchecked.Of("the keychain")
	}
	return a.head, a.kept, nil
}

func (a *Anchor) Write(_ context.Context, head device.Head) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.Locked {
		return contract.Unchecked.Of("the keychain")
	}
	if a.OnWrite != nil {
		a.OnWrite()
	}
	a.head, a.kept = head, true
	a.Writes++
	return nil
}

// value: a head set by a proof, as a keychain rolled back or written by anything but this Mac's engine would hold.
func (a *Anchor) Plant(head device.Head) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.head, a.kept = head, true
}

func (a *Anchor) Head() (device.Head, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.head, a.kept
}
