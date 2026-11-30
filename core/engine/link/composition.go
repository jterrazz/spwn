package link

import (
	"context"
	"io"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/link/internal/application"
	"spwn.sh/core/engine/link/internal/application/gateway"
	"spwn.sh/core/engine/link/internal/infrastructure/door"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
)

// value: the way to one far Mac, as whoever dials it hands it.
type Transport = gateway.Transport

// value: a far Mac this Mac dialed.
type Peer = application.Peer

// value: a guest's own sshd this Mac dialed under the host key pinned for it, and what one command run there gave.
type (
	Shell = door.Shell
	Ran   = door.Ran
)

// value: what the engine hands the brick: the build it runs, the channels of the program, every call of the program
// behind the door of the book, what the book answers the link: a key that says hello, a device by the name this Mac
// gave it, this Mac's public line and its signature of a message, and whether a key signed one; and who is told a
// device tried a call this Mac answers to itself alone: none for a link that tells no one; and who is told what broke
// while the door answered a connection: none for a door that says nothing.
type Given struct {
	Build     channel.Build
	Channels  []channel.Description
	Calls     []call.Handler
	Recognize func(ctx context.Context, line string) (devices.Row, error)
	Named     func(ctx context.Context, name string) (devices.Row, error)
	Own       func(ctx context.Context) (string, error)
	Sign      func(ctx context.Context, message []byte) (string, []byte, error)
	Proves    func(line string, message, signature []byte) bool
	Tried     func(ctx context.Context, device devices.Row)
	Broke     func(err error)
}

// value: the words of a command as one line a POSIX shell reads back into the same words, each quoted whole; a word
// holding a NUL, or no word, is refused.
var Quoted = door.Quoted

// value: a session carried between two streams and a machine's port 22 at an address, as bytes: what `internal pipe`
// does for the owner's ssh.
var Carry = door.Carry

// value: the brick as the engine holds it: the door a far Mac knocks at, the challenge it draws, its hello then each
// of its frames, and the dial to a far Mac, its peers and the calls asked of one. `Answer` and `Through` are the door
// and the dial over one connection, `Open` and `Reach` the same over the network. `Guest` dials a guest's own sshd
// over one connection, as the user named and under the print of the host key pinned for it, and `ReachGuest` the same
// at an address of the network.
type Link struct {
	Challenge func(ctx context.Context, line string) ([]byte, error)
	Greet     func(ctx context.Context, line string, greeting []byte) ([]byte, error)
	Serve     func(ctx context.Context, line string, frame []byte) []byte
	Dial      func(ctx context.Context, line string, transport Transport) (*Peer, error)
	Peers     func() []*Peer
	Ask       func(ctx context.Context, peer *Peer, name string, in, out any) error
	Answer    func(ctx context.Context, conn io.ReadWriteCloser) error
	Through   func(ctx context.Context, device string, conn io.ReadWriteCloser) (*Peer, error)
	Open      func(ctx context.Context, address string) error
	Reach     func(ctx context.Context, device, address string) (*Peer, error)

	Guest      func(ctx context.Context, conn io.ReadWriteCloser, user, fingerprint string) (*Shell, error)
	ReachGuest func(ctx context.Context, address, user, fingerprint string) (*Shell, error)

	// value: the ssh agent the owner's own ssh signs a login to a machine of this Mac through, over one connection:
	// it holds this Mac's device key alone and signs a login only to a session bound to a host key `pinned` says is
	// the one pinned for a machine of this Mac, its line `ssh-ed25519` then its key.
	Agent func(ctx context.Context, conn io.ReadWriter, pinned func(ctx context.Context, hostKey string) bool) error
}

// invariant: the link is composed from the program's own channels: its hello is theirs and nothing else, so two
// builds compare what each composed. Its door and its dial ride ssh with this Mac's device key on both ends, and the
// key a far Mac is asked under is the one ssh proved, never a word it sent.
func Compose(given Given) Link {
	descriptions := map[string]channel.Description{}
	for _, d := range given.Channels {
		descriptions[d.Channel] = d
	}
	link := &application.Link{Hello: channel.Greet(given.Build, given.Channels), Descriptions: descriptions, Calls: given.Calls, Recognize: given.Recognize, Tried: given.Tried, Own: given.Own, Sign: given.Sign, Proves: given.Proves}
	key := door.Key{Own: given.Own, Sign: given.Sign}
	opened := door.Door{Key: key, Recognize: given.Recognize, Challenge: link.Challenge, Greet: link.Greet, Serve: link.Serve, Broke: given.Broke}
	through := func(ctx context.Context, device string, conn io.ReadWriteCloser) (*Peer, error) {
		return dial(ctx, given, link, key, device, func() (io.ReadWriteCloser, error) { return conn, nil }, conn.Close)
	}
	return Link{
		Challenge: link.Challenge, Greet: link.Greet, Serve: link.Serve, Dial: link.Dial, Peers: link.Peers, Ask: link.Ask,
		Answer: opened.Answer, Through: through, Open: opened.Open,
		Reach: func(ctx context.Context, device, address string) (*Peer, error) {
			connect := func() (io.ReadWriteCloser, error) { return door.Reach(ctx, address) }
			return dial(ctx, given, link, key, device, connect, func() error { return nil })
		},
		Guest: func(ctx context.Context, conn io.ReadWriteCloser, user, fingerprint string) (*Shell, error) {
			return door.Guest(ctx, conn, key, user, fingerprint)
		},
		ReachGuest: func(ctx context.Context, address, user, fingerprint string) (*Shell, error) {
			if err := door.Pinned(fingerprint); err != nil {
				return nil, err
			}
			conn, err := door.Reach(ctx, address)
			if err != nil {
				return nil, err
			}
			return door.Guest(ctx, conn, key, user, fingerprint)
		},
		Agent: func(ctx context.Context, conn io.ReadWriter, pinned func(ctx context.Context, hostKey string) bool) error {
			return door.Agent(ctx, conn, key, pinned)
		},
	}
}

// invariant: a far Mac is dialed by the name this Mac's book gave it, and a name the book does not hold connects to
// nothing: the key that answers must be the one the book holds for that name, and the link then says hello under that
// key, as the transport proved it.
func dial(ctx context.Context, given Given, link *application.Link, key door.Key, device string, connect func() (io.ReadWriteCloser, error), unused func() error) (*Peer, error) {
	if given.Named == nil {
		_ = unused()
		return nil, devices.Unknown.Of(device)
	}
	row, err := given.Named(ctx, device)
	if err != nil {
		_ = unused()
		return nil, err
	}
	conn, err := connect()
	if err != nil {
		return nil, err
	}
	way, err := door.Dial(ctx, conn, key, row.Fingerprint)
	if err != nil {
		return nil, err
	}
	peer, err := link.Dial(ctx, way.Line, way)
	if peer == nil {
		_ = way.Close()
	}
	return peer, err
}
