package linktest

import (
	"context"
	"encoding/json"
	"io"
	"slices"
	"strings"
	"sync"
	"testing"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/device/specs/fake"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/confirmation"
)

// value: what a note answers in build A, and in a build where the notes are described otherwise.
type (
	NoInput struct{}
	Note    struct {
		Text string `json:"text"`
	}
	Altered struct {
		Text   string `json:"text"`
		Pinned bool   `json:"pinned"`
	}
	Shelf struct {
		Notes []Note `json:"notes"`
	}
	ShelfAltered struct {
		Notes []Altered `json:"notes"`
	}
	Grant struct {
		Granted bool `json:"granted"`
	}
	GrantAltered struct {
		Granted string `json:"granted"`
	}
	Weather struct {
		Sky string `json:"sky"`
	}
	WeatherAltered struct {
		Sky  string `json:"sky"`
		Wind int    `json:"wind"`
	}
	// value: the way a build answers who asked: the name this Mac's book gave the device, and nothing it said.
	Asker struct {
		Device string `json:"device"`
	}
)

// value: the one guard of the specimen; a program's guards are the engine's to name.
var Guards = []string{"vault"}

// value: how build B departs from build A: a family described otherwise, a family it does not have, or a family whose
// mark it announces as A's while it answers otherwise: the mark that lies. A build may also answer calls of a brick
// composed beside it, as an engine answers its own, tell that brick what a device tried, as an engine does, and hear
// what broke at its door.
type Option struct {
	Alters string
	Lacks  string
	Lies   string
	Adds   []call.Handler
	Tells  func(ctx context.Context, device devices.Row)
	Broke  func(err error)
}

// value: what ran: the name of each call whose handler a far Mac reached.
type Ran struct {
	mu    sync.Mutex
	calls []string
}

func (r *Ran) Names() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return slices.Clone(r.calls)
}

// value: what the link of a Mac was told: each device, by the book's name and fingerprint, that tried a call answered
// at that Mac alone, in order.
type Tried struct {
	mu      sync.Mutex
	devices []devices.Row
}

func (t *Tried) Devices() []devices.Row {
	t.mu.Lock()
	defer t.mu.Unlock()
	return slices.Clone(t.devices)
}

func (t *Tried) add(_ context.Context, device devices.Row) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.devices = append(t.devices, device)
}

func (r *Ran) add(name string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.calls = append(r.calls, name)
}

func bind[Out any](ran *Ran, name string, far bool, answer Out) call.Handler {
	return call.Bind(call.Declaration[NoInput, Out]{Name: name, Summary: "The specimen's " + name + ".", Example: strings.ReplaceAll(name, ".", " "), Far: far}, func(ctx context.Context, _ NoInput) (Out, error) {
		ran.add(name)
		return answer, nil
	})
}

// value: the calls of one build of the specimen: notes, a shelf of notes that needs them, the weather that needs
// nothing, the guard `vault`, who asked, and a call of this Mac alone; each departure of B from A by the option.
func Calls(ran *Ran, options ...Option) (calls []call.Handler, described []call.Handler) {
	altered := func(family string) bool {
		return slices.ContainsFunc(options, func(o Option) bool { return o.Alters == family })
	}
	lies := func(family string) bool {
		return slices.ContainsFunc(options, func(o Option) bool { return o.Lies == family })
	}
	lacks := func(family string) bool {
		return slices.ContainsFunc(options, func(o Option) bool { return o.Lacks == family })
	}
	build := func(answering bool) []call.Handler {
		var out []call.Handler
		notes := altered("notes") || (answering && lies("notes"))
		if !lacks("notes") {
			if notes {
				out = append(out, bind(ran, "notes.read", true, Altered{Text: "milk", Pinned: true}), bind(ran, "shelves.read", true, ShelfAltered{Notes: []Altered{{Text: "milk"}}}))
			} else {
				out = append(out, bind(ran, "notes.read", true, Note{Text: "milk"}), bind(ran, "shelves.read", true, Shelf{Notes: []Note{{Text: "milk"}}}))
			}
		}
		if !lacks("weather") {
			if altered("weather") || (answering && lies("weather")) {
				out = append(out, bind(ran, "weather.read", true, WeatherAltered{Sky: "rain", Wind: 4}))
			} else {
				out = append(out, bind(ran, "weather.read", true, Weather{Sky: "clear"}))
			}
		}
		if altered("vault") {
			out = append(out, bind(ran, "vault.read", true, GrantAltered{Granted: "yes"}))
		} else {
			out = append(out, bind(ran, "vault.read", true, Grant{Granted: true}))
		}
		out = append(out, call.Bind(call.Declaration[NoInput, Asker]{Name: "whoami.read", Summary: "Say who asked.", Example: "whoami read", Far: true}, func(ctx context.Context, _ NoInput) (Asker, error) {
			ran.add("whoami.read")
			admitted, _ := devices.AdmittedFor(ctx)
			return Asker{Device: admitted.Name}, nil
		}))
		out = append(out, bind(ran, "notes.reset", false, Note{}))
		for _, o := range options {
			out = append(out, o.Adds...)
		}
		return out
	}
	return build(true), build(false)
}

// value: one Mac of the matrix, composed in this process: its device key, its book on a shelf of its own and the
// calls that keep it, the calls of its build behind its door, and its link.
type Mac struct {
	Name    string
	Line    string
	Key     *fake.Key
	Hello   []byte
	Ran     *Ran
	Tried   *Tried
	Devices []call.Handler
	Link    link.Link
	// value: the wire this Mac last dialed each other Mac on, by that Mac's name, and the frames it wrote by hand.
	Wires  map[string]*Wire
	forged uint64
}

// invariant: a build is the program's calls and the channels described from them; the hello carries those marks and
// no other, unless the build is the one whose mark lies.
func New(t *testing.T, name, version string, options ...Option) *Mac {
	t.Helper()
	ran := &Ran{}
	calls, described := Calls(ran, options...)
	var families []string
	for _, handler := range calls {
		if meta := handler.Meta(); meta.Far && !slices.Contains(families, meta.Brick()) {
			families = append(families, meta.Brick())
		}
	}
	key := fake.NewKey()
	line, err := key.Public(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	brick := fake.ComposedWith(key, func() []string { return families })
	metas := make([]call.Meta, 0, len(described))
	for _, handler := range described {
		if meta := handler.Meta(); meta.Far {
			metas = append(metas, meta)
		}
	}
	channels, err := channel.Of(metas, Guards, nil)
	if err != nil {
		t.Fatal(err)
	}
	m := &Mac{Name: name, Line: line, Key: key, Hello: channel.Greet(channel.Build{Version: version}, channels).Written(), Ran: ran, Tried: &Tried{}, Devices: brick.Calls, Wires: map[string]*Wire{}}
	tried := func(ctx context.Context, device devices.Row) {
		m.Tried.add(ctx, device)
		for _, o := range options {
			if o.Tells != nil {
				o.Tells(ctx, device)
			}
		}
	}
	broke := func(err error) {
		for _, o := range options {
			if o.Broke != nil {
				o.Broke(err)
			}
		}
	}
	m.Link = link.Compose(link.Given{Build: channel.Build{Version: version}, Channels: channels, Calls: brick.Door(slices.Concat(calls, brick.Calls)), Recognize: brick.Recognize, Named: brick.Named, Own: brick.Own, Sign: brick.Sign, Proves: brick.Proves, Tried: tried, Broke: broke})
	return m
}

// value: the owner pairs b at a, under b's name, for the channels named, every one when none.
func (m *Mac) Pair(t *testing.T, other *Mac, channels string) {
	t.Helper()
	if err := m.PairKey(other.Name, other.Line, channels); err != nil {
		t.Fatal(err)
	}
}

func (m *Mac) PairKey(name, line, channels string) error {
	_, err := Ask(m.Devices, "devices.pair", devices.PairInput{Name: name, Key: line, Channels: channels})
	return err
}

func (m *Mac) Forget(t *testing.T, name string) {
	t.Helper()
	if _, err := Ask(m.Devices, "devices.forget", devices.ForgetInput{Device: name}); err != nil {
		t.Fatal(err)
	}
}

// value: a call of a brick asked at this Mac, with the owner's word given: his yes, and for a call that asks a name,
// that name typed again.
func Ask(handlers []call.Handler, name string, in any) (any, error) {
	for _, handler := range handlers {
		if handler.Meta().Name == name {
			raw, err := json.Marshal(in)
			if err != nil {
				return nil, err
			}
			ctx := confirmation.Given(context.Background())
			if names := handler.Meta().Names; names != "" {
				ctx = confirmation.Named(ctx, call.Field(raw, names))
			}
			return handler.Invoke(ctx, raw, nil)
		}
	}
	return nil, call.Unknown.Of(name)
}

// value: the in-memory transport from one Mac to another: it proves the dialer's key by handing the other's door
// the dialer's line, and nothing the dialer writes can change it.
type Wire struct {
	From string
	To   *Mac
	// value: what the dialer sends is handed through this, for a test that alters a frame or a greeting in flight.
	Bend   func(frame []byte) []byte
	Reword func(greeting []byte) []byte
	// value: every frame the wire carried, as it was sent, and the challenge the far door drew for the last hello.
	mu        sync.Mutex
	sent      [][]byte
	challenge []byte
}

func (w *Wire) Challenge(ctx context.Context) ([]byte, error) {
	raw, err := w.To.Link.Challenge(ctx, w.From)
	if err != nil {
		return nil, err
	}
	if drawn, err := channel.ReadChallenge(raw); err == nil {
		w.remember(drawn.Challenge)
	}
	return raw, nil
}

func (w *Wire) remember(challenge []byte) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.challenge = challenge
}

func (w *Wire) drawn() []byte {
	w.mu.Lock()
	defer w.mu.Unlock()
	return slices.Clone(w.challenge)
}

func (w *Wire) carry(frame []byte) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.sent = append(w.sent, slices.Clone(frame))
}

// invariant: the far door answers its own hello even when it refuses the link, and the wire carries that hello
// alone: each side reaches the verdict by itself.
func (w *Wire) Greet(ctx context.Context, greeting []byte) ([]byte, error) {
	if w.Reword != nil {
		greeting = w.Reword(greeting)
	}
	answered, err := w.To.Link.Greet(ctx, w.From, greeting)
	if answered == nil {
		return nil, err
	}
	return answered, nil
}

func (w *Wire) Send(ctx context.Context, frame []byte) ([]byte, error) {
	if w.Bend != nil {
		frame = w.Bend(frame)
	}
	w.carry(frame)
	return w.To.Link.Serve(ctx, w.From, frame), nil
}

// value: the frames the wire carried, in the order sent.
func (w *Wire) Sent() [][]byte {
	w.mu.Lock()
	defer w.mu.Unlock()
	return slices.Clone(w.sent)
}

// value: a dials b: a's hello answered by b's door, b greeting a back from its side, each holding the verdict.
func Join(t *testing.T, a, b *Mac) (*link.Peer, *link.Peer, error, error) {
	t.Helper()
	ab, errA := a.Dial(b)
	ba, errB := b.Dial(a)
	return ab, ba, errA, errB
}

// value: this Mac dials another on a wire of its own, kept under that Mac's name.
func (m *Mac) Dial(other *Mac) (*link.Peer, error) {
	wire := &Wire{From: m.Line, To: other}
	m.Wires[other.Name] = wire
	return m.Link.Dial(context.Background(), other.Line, wire)
}

// value: a frame written by hand, as a far Mac that bends its own build would write one: sent at the door of the
// Mac this one last dialed, under the line given, on the challenge of that hello and counted far above any frame the
// link sent, so it is read for what it says alone.
func (m *Mac) Forge(to *Mac, line, name, input string) channel.Answer {
	answer, err := channel.ReadAnswer(to.Link.Serve(context.Background(), line, m.Counted(to, name, input)))
	if err != nil {
		return channel.Answer{Failure: &channel.Failure{Code: "unread", Says: err.Error()}}
	}
	return answer
}

// value: the written frame `Forge` sends, for a test that bends its words before it serves them.
func (m *Mac) Counted(to *Mac, name, input string) []byte {
	challenge := make([]byte, channel.ChallengeSize)
	if wire := m.Wires[to.Name]; wire != nil {
		challenge = wire.drawn()
	}
	m.forged++
	return channel.Frame{Challenge: challenge, Count: 1<<32 + m.forged, Call: name, Input: json.RawMessage(input)}.Written()
}

// value: one connection in this process, as two ends: what one end writes the other reads, held until it does, so
// both ends may speak first as two Macs on a network do.
func Pipe() (near, far io.ReadWriteCloser) {
	ab, ba := newBuffer(), newBuffer()
	return end{in: ba, out: ab}, end{in: ab, out: ba}
}

type buffer struct {
	mu     sync.Mutex
	more   *sync.Cond
	data   []byte
	closed bool
}

func newBuffer() *buffer {
	b := &buffer{}
	b.more = sync.NewCond(&b.mu)
	return b
}

func (b *buffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.closed {
		return 0, io.ErrClosedPipe
	}
	b.data = append(b.data, p...)
	b.more.Broadcast()
	return len(p), nil
}

func (b *buffer) Read(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	for len(b.data) == 0 && !b.closed {
		b.more.Wait()
	}
	if len(b.data) == 0 {
		return 0, io.EOF
	}
	n := copy(p, b.data)
	b.data = b.data[n:]
	return n, nil
}

func (b *buffer) Close() error {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.closed = true
	b.more.Broadcast()
	return nil
}

type end struct{ in, out *buffer }

func (e end) Read(p []byte) (int, error)  { return e.in.Read(p) }
func (e end) Write(p []byte) (int, error) { return e.out.Write(p) }
func (e end) Close() error {
	_ = e.in.Close()
	return e.out.Close()
}

// value: this Mac reaches another by the name its book gave that one, over one connection the other's door answers,
// both ends closed with the test.
func (m *Mac) Reach(t *testing.T, door *Mac, name string) (*link.Peer, error) {
	t.Helper()
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	near, far := Pipe()
	go func() { _ = door.Link.Answer(ctx, far) }()
	return m.Link.Through(ctx, name, near)
}

// value: a greeting written by hand: a hello, said under the key line given and signed by the key given, for the
// format, the door's key line and the challenge given.
func Greeting(format int, hello []byte, line string, key *fake.Key, door string, challenge []byte) []byte {
	keyOf := func(line string) string { return strings.Join(strings.Fields(line)[:2], " ") }
	proof, err := key.Sign(context.Background(), channel.Proved(format, keyOf(line), keyOf(door), challenge, hello))
	if err != nil {
		panic(err)
	}
	return channel.Greeting{Hello: hello, Key: line, Proof: proof}.Written()
}
