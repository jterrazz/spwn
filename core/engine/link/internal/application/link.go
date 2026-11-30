package application

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"sync"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/link/contract"
	"spwn.sh/core/engine/link/internal/application/gateway"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/failure"
)

// value: the link of this Mac: its hello, the far calls it answers behind the book, and what it holds of each device
// that said hello, by the key the transport proved.
type Link struct {
	Hello        channel.Hello
	Descriptions map[string]channel.Description
	// invariant: every call of the program, each already behind the book's door; the link answers the ones marked far.
	Calls     []call.Handler
	Recognize func(ctx context.Context, line string) (devices.Row, error)

	mu    sync.Mutex
	heard map[string]Session
	peers []*Peer
}

// value: one link, as one side holds it: the device by the name this Mac's book gave it, the two hellos and their
// verdict.
type Session struct {
	Device  devices.Row
	There   channel.Hello
	Verdict channel.Verdict
}

// invariant: a hello is answered only to a key this Mac's book trusts, and with this Mac's own hello, refused or
// not, so the other side can say what differs. The verdict is the one both sides reach, and it is held under the key
// the transport proved, never under a word of the hello.
func (l *Link) Greet(ctx context.Context, line string, raw []byte) ([]byte, error) {
	device, err := l.Recognize(ctx, line)
	if err != nil {
		l.drop(line)
		return nil, err
	}
	there, err := channel.ReadHello(raw)
	if err != nil {
		l.hold(line, Session{Device: device, Verdict: channel.Verdict{Refused: "spwn"}})
		return l.Hello.Written(), contract.Refused.Because(device.Name, err)
	}
	verdict := channel.Compare(l.Hello, there)
	l.hold(line, Session{Device: device, There: there, Verdict: verdict})
	if !verdict.Open() {
		return l.Hello.Written(), contract.Refused.Of(l.sentence(device.Name, there, verdict))
	}
	return l.Hello.Written(), nil
}

// invariant: a frame is answered only after the book recognizes the key that sent it, at every frame, and on a link
// whose hello was open. It is read strictly, so a frame that says where it comes from is refused; a call not marked
// far is refused before its handler runs, and so is a call on a channel that is off. Who asks is the key the
// transport proved, handed to the door of the book, and never a word of the frame.
func (l *Link) Serve(ctx context.Context, line string, raw []byte) []byte {
	device, err := l.Recognize(ctx, line)
	if err != nil {
		l.drop(line)
		return refused(err)
	}
	session, heard := l.session(line)
	switch {
	case !heard:
		return refused(contract.Unopened.Of(device.Name))
	case !session.Verdict.Open():
		return refused(contract.Refused.Of(l.sentence(device.Name, session.There, session.Verdict)))
	}
	frame, err := channel.ReadFrame(raw)
	if err != nil {
		return refused(contract.BadFrame.Because(device.Name, err))
	}
	at := slices.IndexFunc(l.Calls, func(h call.Handler) bool { return h.Meta().Name == frame.Call })
	if at < 0 {
		return refused(call.Unknown.Of(frame.Call))
	}
	handler := l.Calls[at]
	meta := handler.Meta()
	switch {
	case !meta.Far:
		return refused(contract.Local.Of(meta.Name))
	case !session.Verdict.On(meta.Brick()):
		return refused(contract.Off.Of(l.sentence(device.Name, session.There, session.Verdict)))
	}
	out, err := handler.Invoke(devices.Presenting(ctx, line), frame.Input, nil)
	if err != nil {
		return refused(err)
	}
	document, err := json.Marshal(out)
	if err != nil {
		return refused(failure.Unexpected.Because(meta.Name, err))
	}
	return channel.Answer{Document: document}.Written()
}

func refused(err error) []byte {
	e := failure.From(err)
	return channel.Answer{Failure: &channel.Failure{Code: string(e.Mode.Code), Says: e.Error()}}.Written()
}

func (l *Link) hold(line string, session Session) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.heard == nil {
		l.heard = map[string]Session{}
	}
	l.heard[keyOf(line)] = session
}

// invariant: a key the book no longer recognizes keeps nothing here: what it said hello with, and every peer this Mac
// dialed with it, are dropped at the first frame or hello that finds it forgotten.
func (l *Link) session(line string) (Session, bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	session, heard := l.heard[keyOf(line)]
	return session, heard
}

func (l *Link) drop(line string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.heard, keyOf(line))
	l.peers = slices.DeleteFunc(l.peers, func(p *Peer) bool { return keyOf(p.line) == keyOf(line) })
}

// value: a key line without the words after the key, which name nothing: a key is the same key whatever it says of
// itself.
func keyOf(line string) string {
	fields := strings.Fields(line)
	if len(fields) < 2 {
		return line
	}
	return fields[0] + " " + fields[1]
}

func (l *Link) sentence(peer string, there channel.Hello, verdict channel.Verdict) string {
	return channel.Sentence(peer, l.Hello, there, verdict, l.Descriptions, nil)
}

// value: a far Mac this Mac dialed: the device by the name this Mac's book gave it, the way to it, and the verdict
// of the two hellos, tripped when a channel's mark lied.
type Peer struct {
	Device    devices.Row
	line      string
	transport gateway.Transport
	mu        sync.Mutex
	there     channel.Hello
	verdict   channel.Verdict
}

// invariant: a Mac is dialed only by a key this Mac's book trusts, which is never this Mac's own: so no peer, and
// nothing it says, can stand for this Mac. Its hello is compared to this Mac's the way it compares, so both sides
// hold one verdict; a link refused is kept, and every call on it refused.
func (l *Link) Dial(ctx context.Context, line string, transport gateway.Transport) (*Peer, error) {
	device, err := l.Recognize(ctx, line)
	if err != nil {
		return nil, err
	}
	raw, err := transport.Greet(ctx, l.Hello.Written())
	if err != nil {
		return nil, contract.Refused.Because(device.Name, err)
	}
	peer := &Peer{Device: device, line: line, transport: transport}
	there, err := channel.ReadHello(raw)
	if err != nil {
		peer.verdict = channel.Verdict{Refused: "spwn"}
		l.add(peer)
		return peer, contract.Refused.Because(device.Name, err)
	}
	peer.there, peer.verdict = there, channel.Compare(l.Hello, there)
	l.add(peer)
	if !peer.verdict.Open() {
		return peer, contract.Refused.Of(l.sentence(device.Name, there, peer.verdict))
	}
	return peer, nil
}

func (l *Link) add(peer *Peer) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.peers = slices.DeleteFunc(l.peers, func(p *Peer) bool { return p.Device.Fingerprint == peer.Device.Fingerprint })
	l.peers = append(l.peers, peer)
}

// value: the Macs this Mac dialed, in the order it dialed them, whose link is open.
func (l *Link) Peers() []*Peer {
	l.mu.Lock()
	defer l.mu.Unlock()
	var open []*Peer
	for _, peer := range l.peers {
		if peer.Verdict().Open() {
			open = append(open, peer)
		}
	}
	return open
}

func (p *Peer) Verdict() channel.Verdict {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.verdict
}

func (p *Peer) trip(family string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.verdict = p.verdict.Trip(family)
}

// invariant: a call is sent only to a device this Mac's book still trusts, and only on a channel that is on, so one off is refused here before a frame leaves; what
// comes back is read strictly as the document the channel's mark promised, and one that does not read so trips the
// channel off, with every channel that needs it, until the next hello.
func (l *Link) Ask(ctx context.Context, peer *Peer, name string, in any, out any) error {
	if _, err := l.Recognize(ctx, peer.line); err != nil {
		l.drop(peer.line)
		return err
	}
	family, _, _ := strings.Cut(name, ".")
	verdict := peer.Verdict()
	if !verdict.On(family) {
		return contract.Off.Of(l.sentence(peer.Device.Name, peer.there, verdict))
	}
	input, err := json.Marshal(in)
	if err != nil {
		return call.BadInput.Because(name, err)
	}
	raw, err := peer.transport.Send(ctx, channel.Frame{Call: name, Input: input}.Written())
	if err != nil {
		return contract.Refused.Because(peer.Device.Name, err)
	}
	answer, err := channel.ReadAnswer(raw)
	if err != nil {
		peer.trip(family)
		return contract.BadFrame.Because(peer.Device.Name, err)
	}
	if answer.Failure != nil {
		return contract.Answered.Of(peer.Device.Name + ": " + answer.Failure.Says)
	}
	if err := channel.Strict(answer.Document, out); err != nil {
		peer.trip(family)
		return contract.BadFrame.Because(peer.Device.Name, err)
	}
	return nil
}
