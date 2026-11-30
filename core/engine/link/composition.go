package link

import (
	"context"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/link/internal/application"
	"spwn.sh/core/engine/link/internal/application/gateway"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
)

// value: the way to one far Mac, as whoever dials it hands it.
type Transport = gateway.Transport

// value: a far Mac this Mac dialed.
type Peer = application.Peer

// value: what the engine hands the brick: the build it runs, the channels of the program, every call of the program
// behind the door of the book, and what the book answers the link: a key that says hello, this Mac's signature of a
// message, and whether a key signed one.
type Given struct {
	Build     channel.Build
	Channels  []channel.Description
	Calls     []call.Handler
	Recognize func(ctx context.Context, line string) (devices.Row, error)
	Sign      func(ctx context.Context, message []byte) (string, []byte, error)
	Proves    func(line string, message, signature []byte) bool
}

// value: the brick as the engine holds it: the door a far Mac knocks at, the challenge it draws, its hello then each
// of its frames, and the dial to a far Mac, its peers and the calls asked of one.
type Link struct {
	Challenge func(ctx context.Context, line string) ([]byte, error)
	Greet     func(ctx context.Context, line string, greeting []byte) ([]byte, error)
	Serve     func(ctx context.Context, line string, frame []byte) []byte
	Dial      func(ctx context.Context, line string, transport Transport) (*Peer, error)
	Peers     func() []*Peer
	Ask       func(ctx context.Context, peer *Peer, name string, in, out any) error
}

// invariant: the link is composed from the program's own channels: its hello is theirs and nothing else, so two
// builds compare what each composed.
func Compose(given Given) Link {
	descriptions := map[string]channel.Description{}
	for _, d := range given.Channels {
		descriptions[d.Channel] = d
	}
	link := &application.Link{Hello: channel.Greet(given.Build, given.Channels), Descriptions: descriptions, Calls: given.Calls, Recognize: given.Recognize, Sign: given.Sign, Proves: given.Proves}
	return Link{Challenge: link.Challenge, Greet: link.Greet, Serve: link.Serve, Dial: link.Dial, Peers: link.Peers, Ask: link.Ask}
}
