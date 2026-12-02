package application

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"slices"
	"strconv"
	"strings"
	"sync"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/link/contract"
	"spwn.sh/core/engine/link/internal/application/gateway"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/failure"
)

// value: the link of this Mac: its hello, the far calls it answers behind the book, what it holds of each device
// that said hello, by the key the transport proved, and the key that signs this Mac's own hellos.
type Link struct {
	Hello        channel.Hello
	Descriptions map[string]channel.Description
	// invariant: every call of the program, each already behind the book's door; the link answers the ones marked far.
	Calls     []call.Handler
	Recognize func(ctx context.Context, line string) (devices.Row, error)
	// value: this Mac's device key: its public line, its signature of a message with the line it signed with; and
	// whether a key signed one.
	Own    func(ctx context.Context) (string, error)
	Sign   func(ctx context.Context, message []byte) (string, []byte, error)
	Proves func(line string, message, signature []byte) bool
	// value: who is told a device the book recognized sent a frame naming a call this Mac answers to itself alone;
	// none for a link that tells no one.
	Tried func(ctx context.Context, device devices.Row)

	mu    sync.Mutex
	asked map[string][]byte
	heard map[string]Session
	peers []*Peer
}

// value: one link, as one side holds it: the device by the name this Mac's book gave it, the two hellos and their
// verdict, the challenge the hello answered, and the count of the last frame received on it.
type Session struct {
	Device    devices.Row
	There     channel.Hello
	Verdict   channel.Verdict
	Challenge []byte
	Count     uint64
}

// invariant: a challenge is drawn only for a key this Mac's book trusts, from the system's randomness, fresh at each
// ask: it replaces any the key was handed before, and one hello alone may answer it, once.
func (l *Link) Challenge(ctx context.Context, line string) ([]byte, error) {
	if _, err := l.Recognize(ctx, line); err != nil {
		l.drop(line)
		return nil, err
	}
	drawn := make([]byte, channel.ChallengeSize)
	if _, err := rand.Read(drawn); err != nil {
		return nil, failure.Unexpected.Because("link.challenge", err)
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.asked == nil {
		l.asked = map[string][]byte{}
	}
	l.asked[keyOf(line)] = drawn
	return channel.Challenge{Challenge: drawn}.Written(), nil
}

// invariant: a hello is answered only to a key this Mac's book trusts, that answers the challenge this Mac drew for
// it, signed by the key the transport proved and naming no other: a hello with no challenge, of another key, or
// signed by any other key is refused unread, and the session that key held before is dropped. It is answered with
// this Mac's own hello, refused or not, so the other side can say what differs. The verdict is the one both sides
// reach, and it is held under the key the transport proved, never under a word of the hello.
func (l *Link) Greet(ctx context.Context, line string, raw []byte) ([]byte, error) {
	device, err := l.Recognize(ctx, line)
	if err != nil {
		l.drop(line)
		return nil, err
	}
	challenge := l.take(line)
	if challenge == nil {
		l.forget(line)
		return nil, contract.Unproved.Of(device.Name + ": no challenge was drawn for this hello")
	}
	greeting, err := channel.ReadGreeting(raw)
	switch {
	case err != nil:
		l.forget(line)
		return nil, contract.Unproved.Because(device.Name, err)
	case keyOf(greeting.Key) != keyOf(line):
		l.forget(line)
		return nil, contract.Unproved.Of(device.Name + ": the hello names another key than the one the link proved")
	case !l.proves(ctx, line, challenge, greeting):
		l.forget(line)
		return nil, contract.Unproved.Of(device.Name + ": the hello is not signed by its key for this challenge, this door and this format")
	}
	there, err := channel.ReadHello(greeting.Hello)
	if err != nil {
		l.hold(line, Session{Device: device, Verdict: channel.Verdict{Refused: "spwn"}, Challenge: challenge})
		return l.Hello.Written(), contract.Refused.Because(device.Name, err)
	}
	verdict := channel.Compare(l.Hello, there)
	l.hold(line, Session{Device: device, There: there, Verdict: verdict, Challenge: challenge})
	if !verdict.Open() {
		return l.Hello.Written(), contract.Refused.Of(l.sentence(device.Name, there, verdict, l.theirs(line)))
	}
	return l.Hello.Written(), nil
}

// invariant: a hello is proved only by the key the transport proved, signing this format, that key, this Mac's own
// key and the challenge drawn with the hello: a door that cannot read its own key proves none.
func (l *Link) proves(ctx context.Context, line string, challenge []byte, greeting channel.Greeting) bool {
	if l.Proves == nil || l.Own == nil {
		return false
	}
	own, err := l.Own(ctx)
	if err != nil {
		return false
	}
	return l.Proves(line, channel.Proved(channel.Format, keyOf(line), keyOf(own), challenge, greeting.Hello), greeting.Proof)
}

// invariant: a frame is answered only after the book recognizes the key that sent it, at every frame, and on a link
// whose hello was open. It is read strictly, so a frame that says where it comes from is refused; it is answered
// once, on the hello it follows, so a frame received before, or one of an earlier hello, is refused before it is
// looked at further. A call not marked far is refused before its handler runs, and so is a call on a channel that is
// off. Who asks is the key the transport proved, handed to the door of the book, and never a word of the frame.
// `link.describe` alone is answered on a link a guard refused too, since the sentence of that refusal names where the
// guard differs.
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
	case !readable(session.Verdict):
		return refused(contract.Refused.Of(l.sentence(device.Name, session.There, session.Verdict, l.theirs(line))))
	}
	frame, err := channel.ReadFrame(raw)
	if err != nil {
		return refused(contract.BadFrame.Because(device.Name, err))
	}
	if err := l.count(line, device.Name, frame); err != nil {
		return refused(err)
	}
	l.tried(ctx, device, frame.Call)
	switch {
	case frame.Call == channel.Describing:
		return l.describe(device.Name, frame.Input)
	case !session.Verdict.Open():
		return refused(contract.Refused.Of(l.sentence(device.Name, session.There, session.Verdict, l.theirs(line))))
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
		return refused(contract.Off.Of(l.sentence(device.Name, session.There, session.Verdict, l.theirs(line))))
	case meta.Here != nil && meta.Here(frame.Input):
		return refused(contract.Local.Of(meta.Name + ": its input names a path of the Mac that answers"))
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

// invariant: a frame is counted on the challenge of the hello it follows, and only above the last frame received on
// it: a frame of an earlier hello, or one received before, is refused and changes nothing.
func (l *Link) count(line, device string, frame channel.Frame) error {
	l.mu.Lock()
	defer l.mu.Unlock()
	session, heard := l.heard[keyOf(line)]
	switch {
	case !heard:
		return contract.Unopened.Of(device)
	case !bytes.Equal(frame.Challenge, session.Challenge):
		return contract.Replayed.Of(device + ": the frame follows an earlier hello")
	case frame.Count <= session.Count:
		return contract.Replayed.Of(device + ": frame " + strconv.FormatUint(frame.Count, 10) + " came after frame " + strconv.FormatUint(session.Count, 10))
	}
	session.Count = frame.Count
	l.heard[keyOf(line)] = session
	return nil
}

// invariant: a device is said to have tried what is not its own only when a frame it sent, read whole, names a call
// this program answers at this Mac alone: no build of the program asks one through the link, so no honest Mac is ever
// said to. Who tried is the key the transport proved, as the book recognized it, never a word of the frame. A frame
// that reaches nothing this Mac holds (a call it does not have, a far call on a channel that is off or that the
// device was not paired for, a frame refused whole) changes nothing here, and accuses nobody.
func (l *Link) tried(ctx context.Context, device devices.Row, name string) {
	if l.Tried == nil {
		return
	}
	if slices.ContainsFunc(l.Calls, func(h call.Handler) bool { return h.Meta().Name == name && !h.Meta().Far }) {
		l.Tried(ctx, device)
	}
}

func refused(err error) []byte {
	e := failure.From(err)
	return channel.Answer{Failure: &channel.Failure{Code: string(e.Mode.Code), Says: e.Error()}}.Written()
}

// value: whether a frame of the other build can be read at all: not when the two hellos differ in their format or in
// the link's own mark.
func readable(verdict channel.Verdict) bool {
	return verdict.Refused != "spwn" && verdict.Refused != "link"
}

// invariant: this build's description of a channel is given as its hello marked it, and a channel it does not
// describe is refused: the description is the program's own, the same every device reads in its channels page.
func (l *Link) describe(device string, input json.RawMessage) []byte {
	var asked channel.Describe
	if err := channel.Strict(input, &asked); err != nil {
		return refused(contract.BadFrame.Because(device, err))
	}
	described, held := l.Descriptions[asked.Channel]
	if !held {
		return refused(contract.Undescribed.Of(asked.Channel))
	}
	document, err := json.Marshal(described)
	if err != nil {
		return refused(failure.Unexpected.Because(channel.Describing, err))
	}
	return channel.Answer{Document: document}.Written()
}

// invariant: where two marks differ, the dialer asks the other build's description of that channel once, at the
// hello, so its sentence names the first place the two part; a description that cannot be read leaves that place
// unsaid and changes no verdict, since the marks alone decide.
func described(ctx context.Context, peer *Peer, verdict channel.Verdict) map[string]channel.Description {
	theirs := map[string]channel.Description{}
	if !readable(verdict) {
		return theirs
	}
	for _, status := range verdict.Channels {
		if status.State != channel.Differs {
			continue
		}
		input, err := json.Marshal(channel.Describe{Channel: status.Channel})
		if err != nil {
			continue
		}
		raw, err := peer.send(ctx, channel.Describing, input)
		if err != nil {
			continue
		}
		answer, err := channel.ReadAnswer(raw)
		if err != nil || answer.Failure != nil {
			continue
		}
		var description channel.Description
		if channel.Strict(answer.Document, &description) != nil || description.Channel != status.Channel {
			continue
		}
		theirs[status.Channel] = description
	}
	return theirs
}

// value: the descriptions the other build gave, when this Mac dialed the device that holds this key.
func (l *Link) theirs(line string) map[string]channel.Description {
	l.mu.Lock()
	defer l.mu.Unlock()
	at := slices.IndexFunc(l.peers, func(p *Peer) bool { return keyOf(p.line) == keyOf(line) })
	if at < 0 {
		return nil
	}
	return l.peers[at].theirs
}

func (l *Link) hold(line string, session Session) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.heard == nil {
		l.heard = map[string]Session{}
	}
	l.heard[keyOf(line)] = session
}

// value: the challenge drawn for this key, taken: no second hello answers it.
func (l *Link) take(line string) []byte {
	l.mu.Lock()
	defer l.mu.Unlock()
	drawn := l.asked[keyOf(line)]
	delete(l.asked, keyOf(line))
	return drawn
}

// invariant: a key the book no longer recognizes keeps nothing here: what it said hello with, and every peer this Mac
// dialed with it, are dropped at the first frame or hello that finds it forgotten.
func (l *Link) session(line string) (Session, bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	session, heard := l.heard[keyOf(line)]
	return session, heard
}

// value: what a key said hello with dropped, and the challenge drawn for it, while this Mac's own dial of it stays.
func (l *Link) forget(line string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.heard, keyOf(line))
	delete(l.asked, keyOf(line))
}

func (l *Link) drop(line string) {
	l.forget(line)
	l.mu.Lock()
	defer l.mu.Unlock()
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

func (l *Link) sentence(peer string, there channel.Hello, verdict channel.Verdict, theirs map[string]channel.Description) string {
	return channel.Sentence(peer, l.Hello, there, verdict, l.Descriptions, theirs)
}

// value: a far Mac this Mac dialed: the device by the name this Mac's book gave it, the way to it, the challenge its
// hello answered and the count of the last frame sent on it, the verdict of the two hellos, tripped when a channel's
// mark lied, and its build's description of each channel whose mark differs.
type Peer struct {
	Device    devices.Row
	line      string
	transport gateway.Transport
	challenge []byte
	sending   sync.Mutex
	count     uint64
	mu        sync.Mutex
	there     channel.Hello
	verdict   channel.Verdict
	theirs    map[string]channel.Description
}

// invariant: frames leave one at a time, each counted one above the last on the hello they follow, so the door reads
// them in the order they were counted.
func (p *Peer) send(ctx context.Context, name string, input json.RawMessage) ([]byte, error) {
	p.sending.Lock()
	defer p.sending.Unlock()
	p.count++
	return p.transport.Send(ctx, channel.Frame{Challenge: p.challenge, Count: p.count, Call: name, Input: input}.Written())
}

// invariant: a Mac is dialed only by a key this Mac's book trusts, which is never this Mac's own: so no peer, and
// nothing it says, can stand for this Mac. Its door draws a challenge, and this Mac's hello is signed with it, with
// the format and both keys, by this Mac's device key, so a Mac with no device key dials none. Its hello is compared to this Mac's the way it compares,
// so both sides hold one verdict; a link refused is kept, and every call on it refused.
func (l *Link) Dial(ctx context.Context, line string, transport gateway.Transport) (*Peer, error) {
	device, err := l.Recognize(ctx, line)
	if err != nil {
		return nil, err
	}
	if l.Sign == nil || l.Own == nil {
		return nil, contract.Refused.Because(device.Name, devices.NoKey.Of("this Mac"))
	}
	own, err := l.Own(ctx)
	if err != nil {
		return nil, contract.Refused.Because(device.Name, err)
	}
	raw, err := transport.Challenge(ctx)
	if err != nil {
		return nil, contract.Refused.Because(device.Name, err)
	}
	challenge, err := channel.ReadChallenge(raw)
	if err != nil {
		return nil, contract.Refused.Because(device.Name, err)
	}
	hello := l.Hello.Written()
	signed, proof, err := l.Sign(ctx, channel.Proved(channel.Format, keyOf(own), keyOf(line), challenge.Challenge, hello))
	switch {
	case err != nil:
		return nil, contract.Refused.Because(device.Name, err)
	case keyOf(signed) != keyOf(own):
		return nil, contract.Refused.Of(device.Name + ": this Mac's device key changed while it signed its hello")
	}
	raw, err = transport.Greet(ctx, channel.Greeting{Hello: hello, Key: own, Proof: proof}.Written())
	if err != nil {
		return nil, contract.Refused.Because(device.Name, err)
	}
	peer := &Peer{Device: device, line: line, transport: transport, challenge: challenge.Challenge}
	there, err := channel.ReadHello(raw)
	if err != nil {
		peer.verdict = channel.Verdict{Refused: "spwn"}
		l.add(peer)
		return peer, contract.Refused.Because(device.Name, err)
	}
	peer.there, peer.verdict = there, channel.Compare(l.Hello, there)
	peer.theirs = described(ctx, peer, peer.verdict)
	l.add(peer)
	if !peer.verdict.Open() {
		return peer, contract.Refused.Of(l.sentence(device.Name, there, peer.verdict, peer.theirs))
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

// invariant: a call is sent only to a device this Mac's book still trusts, and only on a channel that is on, so one
// off is refused here before a frame leaves; what comes back is read strictly as the document the channel's mark
// promised, and one that does not read so trips the channel off, with every channel that needs it, until the next
// hello.
func (l *Link) Ask(ctx context.Context, peer *Peer, name string, in any, out any) error {
	if _, err := l.Recognize(ctx, peer.line); err != nil {
		l.drop(peer.line)
		return err
	}
	family, _, _ := strings.Cut(name, ".")
	verdict := peer.Verdict()
	if !verdict.On(family) {
		return contract.Off.Of(l.sentence(peer.Device.Name, peer.there, verdict, peer.theirs))
	}
	input, err := json.Marshal(in)
	if err != nil {
		return call.BadInput.Because(name, err)
	}
	raw, err := peer.send(ctx, name, input)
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
