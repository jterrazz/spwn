package linktest

import (
	"context"
	"encoding/json"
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
// composed beside it, as an engine answers its own, and tell that brick what a device tried, as an engine does.
type Option struct {
	Alters string
	Lacks  string
	Lies   string
	Adds   []call.Handler
	Tells  func(ctx context.Context, device devices.Row)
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
	Ran     *Ran
	Tried   *Tried
	Devices []call.Handler
	Link    link.Link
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
	brick, line := fake.Composed(func() []string { return families })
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
	m := &Mac{Name: name, Line: line, Ran: ran, Tried: &Tried{}, Devices: brick.Calls}
	tried := func(ctx context.Context, device devices.Row) {
		m.Tried.add(ctx, device)
		for _, o := range options {
			if o.Tells != nil {
				o.Tells(ctx, device)
			}
		}
	}
	m.Link = link.Compose(link.Given{Build: channel.Build{Version: version}, Channels: channels, Calls: brick.Door(slices.Concat(calls, brick.Calls)), Recognize: brick.Recognize, Tried: tried})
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

// value: a call of a brick asked at this Mac, with the owner's word given.
func Ask(handlers []call.Handler, name string, in any) (any, error) {
	for _, handler := range handlers {
		if handler.Meta().Name == name {
			raw, err := json.Marshal(in)
			if err != nil {
				return nil, err
			}
			return handler.Invoke(confirmation.Given(context.Background()), raw, nil)
		}
	}
	return nil, call.Unknown.Of(name)
}

// value: the in-memory transport from one Mac to another: it proves the dialer's key by handing the other's door
// the dialer's line, and nothing the dialer writes can change it.
type Wire struct {
	From string
	To   *Mac
	// value: what the far side answers is handed through this, for a test that alters a frame in flight.
	Bend func(frame []byte) []byte
}

// invariant: the far door answers its own hello even when it refuses the link, and the wire carries that hello
// alone: each side reaches the verdict by itself.
func (w Wire) Greet(ctx context.Context, hello []byte) ([]byte, error) {
	answered, err := w.To.Link.Greet(ctx, w.From, hello)
	if answered == nil {
		return nil, err
	}
	return answered, nil
}

func (w Wire) Send(ctx context.Context, frame []byte) ([]byte, error) {
	if w.Bend != nil {
		frame = w.Bend(frame)
	}
	return w.To.Link.Serve(ctx, w.From, frame), nil
}

// value: a dials b: a's hello answered by b's door, b greeting a back from its side, each holding the verdict.
func Join(t *testing.T, a, b *Mac) (*link.Peer, *link.Peer, error, error) {
	t.Helper()
	ab, errA := a.Link.Dial(context.Background(), b.Line, Wire{From: a.Line, To: b})
	ba, errB := b.Link.Dial(context.Background(), a.Line, Wire{From: b.Line, To: a})
	return ab, ba, errA, errB
}
