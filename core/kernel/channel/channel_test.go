package channel_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"reflect"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

type nothing struct{}

type greeting struct {
	Greeting string `json:"greeting"`
	Answer   string `json:"answer"`
}

type routed struct {
	Greeting string `json:"greeting"`
	Answer   string `json:"answer"`
	To       string `json:"to"`
}

type spoken struct {
	Answer   string `json:"answer"`
	Greeting string `json:"greeting"`
}

type numbered struct {
	Greeting int    `json:"greeting"`
	Answer   string `json:"answer"`
}

type note struct {
	Text string   `json:"text"`
	Of   greeting `json:"of"`
}

type shelf struct {
	Notes []note `json:"notes,omitempty"`
}

type secret struct {
	Name string `json:"name"`
}

var gone = failure.Mode{Code: "example.gone", Type: failure.NotFound, When: "the greeting is gone", Repair: "greet again"}

func meta[Out any](name, summary string, errors ...failure.Mode) call.Meta {
	return call.Bind(call.Declaration[nothing, Out]{Name: name, Summary: summary, Example: strings.ReplaceAll(name, ".", " "), Errors: errors},
		func(context.Context, nothing) (Out, error) {
			var out Out
			return out, nil
		}).Meta()
}

// value: build A, the program the proofs compare every other build with: a plain channel, one that needs it, one
// that needs that one, and a guard.
func buildA() []call.Meta {
	return []call.Meta{
		meta[greeting]("example.read", "Read the greeting.", gone),
		meta[note]("notes.read", "Read a note."),
		meta[shelf]("shelves.read", "Read the shelf of notes."),
		meta[secret]("vault.list", "List the secrets by name."),
	}
}

func described(metas []call.Meta) []channel.Description {
	return describedWith(metas, lists)
}

func describedWith(metas []call.Meta, closed []schema.Closed) []channel.Description {
	descriptions, err := channel.Of(metas, []string{"vault"}, closed)
	if err != nil {
		panic(err)
	}
	return descriptions
}

// value: a closed list of words and one of variants, as a brick declares the lists its documents put on the wire.
type mood string

const (
	calm  mood = "calm"
	glad  mood = "glad"
	cross mood = "cross"
)

type shown interface {
	shown()
}

type (
	said struct {
		Words string `json:"words"`
	}
	sung struct {
		Notes int `json:"notes"`
	}
	drawn struct {
		Lines int `json:"lines"`
	}
)

func (said) shown()  {}
func (sung) shown()  {}
func (drawn) shown() {}

func (v said) MarshalJSON() ([]byte, error) { return variant("said", map[string]any{"words": v.Words}) }
func (v sung) MarshalJSON() ([]byte, error) { return variant("sung", map[string]any{"notes": v.Notes}) }
func (v drawn) MarshalJSON() ([]byte, error) {
	return variant("drawn", map[string]any{"lines": v.Lines})
}

func variant(kind string, fields map[string]any) ([]byte, error) {
	fields["kind"] = kind
	return json.Marshal(fields)
}

type told struct {
	Mood  mood  `json:"mood"`
	Shown shown `json:"shown"`
}

var lists = []schema.Closed{schema.WordsOf(calm, glad), schema.VariantsOf[shown]("kind", said{}, sung{})}

// invariant: a closed list is part of the mark: a word or a variant added to it moves the mark of every channel that
// carries it, Compare switches that channel off, and the sentence names the list and the word; a named text or an
// interface no list declares refuses the description.
func TestAWordOrAVariantAddedToAClosedListMovesTheMark(t *testing.T) {
	metas := append(buildA(), meta[told]("moods.read", "Read the mood."))
	here := described(metas)
	for does, c := range map[string]struct {
		closed []schema.Closed
		says   string
	}{
		"a word added":       {[]schema.Closed{schema.WordsOf(calm, glad, cross), lists[1]}, "`moods.read` answers `mood` with the word `cross` there, not here"},
		"a variant added":    {[]schema.Closed{lists[0], schema.VariantsOf[shown]("kind", said{}, sung{}, drawn{})}, "`moods.read` answers `shown` as the variant `drawn` there, not here"},
		"a variant replaced": {[]schema.Closed{lists[0], schema.VariantsOf[shown]("kind", said{}, drawn{})}, "`moods.read` answers `shown` as the variant `drawn` there, not here"},
	} {
		there := describedWith(metas, c.closed)
		mine, theirs := map[string]channel.Description{}, map[string]channel.Description{}
		for i := range here {
			mine[here[i].Channel], theirs[there[i].Channel] = here[i], there[i]
		}
		if channel.Mark(mine["moods"]) == channel.Mark(theirs["moods"]) {
			t.Errorf("%s: the mark did not move", does)
			continue
		}
		helloHere := channel.Greet(channel.Build{Version: "0.42.0"}, here)
		helloThere := channel.Greet(channel.Build{Version: "0.43.0"}, there)
		v := channel.Compare(helloHere, helloThere)
		if v.Of("moods").State != channel.Differs || !v.On("example") {
			t.Errorf("%s: got %+v", does, v.Channels)
		}
		if sentence := channel.Sentence("Mac mini", helloHere, helloThere, v, mine, theirs); !strings.Contains(sentence, c.says) {
			t.Errorf("%s: the sentence says %q, want it to say %q", does, sentence, c.says)
		}
	}
	plain := marks([]call.Meta{meta[struct {
		Words string `json:"words"`
	}]("moods.say", "Say.")})["moods"]
	if kinded := marks([]call.Meta{meta[said]("moods.say", "Say.")})["moods"]; kinded == plain {
		t.Error("a document that writes its own kind is marked as one that does not")
	}
	if _, err := channel.Of(metas, nil, lists[1:]); err == nil || !strings.Contains(err.Error(), "the named text `channel_test.mood`") {
		t.Errorf("a named text no list declares is described: %v", err)
	}
	if _, err := channel.Of(metas, nil, lists[:1]); err == nil || !strings.Contains(err.Error(), "the interface `channel_test.shown`") {
		t.Errorf("an interface no list declares is described: %v", err)
	}
}

func marks(metas []call.Meta) map[string]string {
	marked := map[string]string{}
	for _, d := range described(metas) {
		marked[d.Channel] = channel.Mark(d)
	}
	return marked
}

func with(metas []call.Meta, replaced call.Meta) []call.Meta {
	changed := slices.Clone(metas)
	for i, m := range changed {
		if m.Name == replaced.Name {
			changed[i] = replaced
		}
	}
	return changed
}

// invariant: a channel's mark moves when what crosses between two builds changes, and only then: a summary, an
// example, the words of a failure, the order of the calls and the name of a Go type move nothing; a field, a type,
// a failure code, a confirmation and a watch each move it.
func TestAMarkMovesWithAFieldAndNeverWithAWord(t *testing.T) {
	base := marks(buildA())["example"]
	reworded := gone
	reworded.When, reworded.Repair = "the greeting went away", "say hello once more"
	for does, metas := range map[string][]call.Meta{
		"a summary reworded":          with(buildA(), meta[greeting]("example.read", "Say what the greeting is.", gone)),
		"a failure's words reworded":  with(buildA(), meta[greeting]("example.read", "Read the greeting.", reworded)),
		"the fields in another order": with(buildA(), meta[spoken]("example.read", "Read the greeting.", gone)),
		"the calls in another order":  slices.Concat(buildA()[1:], buildA()[:1]),
		"another Go type of one shape": with(buildA(), meta[struct {
			Greeting string `json:"greeting"`
			Answer   string `json:"answer"`
		}]("example.read", "Read the greeting.", gone)),
		"the example of its command": with(buildA(), func() call.Meta {
			m := meta[greeting]("example.read", "Read the greeting.", gone)
			m.Example = "example read --now"
			return m
		}()),
		"a channel beside it, changed": with(buildA(), meta[struct{ Name, Kind string }]("vault.list", "List.")),
	} {
		if got := marks(metas)["example"]; got != base {
			t.Errorf("%s: the mark moved", does)
		}
	}
	for does, metas := range map[string][]call.Meta{
		"a field added":          with(buildA(), meta[routed]("example.read", "Read the greeting.", gone)),
		"a field's type changed": with(buildA(), meta[numbered]("example.read", "Read the greeting.", gone)),
		"a failure code removed": with(buildA(), meta[greeting]("example.read", "Read the greeting.")),
		"a call added":           append(buildA(), meta[greeting]("example.list", "List the greetings.")),
		"a call that asks first": with(buildA(), func() call.Meta {
			m := meta[greeting]("example.read", "Read the greeting.", gone)
			m.Confirms = true
			return m
		}()),
		"a call that answers again": with(buildA(), func() call.Meta {
			m := meta[greeting]("example.read", "Read the greeting.", gone)
			m.Watch = true
			return m
		}()),
	} {
		if got := marks(metas)["example"]; got == base {
			t.Errorf("%s: the mark did not move", does)
		}
	}
}

// invariant: the bytes a mark is taken from hold no space and the same order whatever order the program declared,
// and the hello is the same bytes however its maps were filled.
func TestAMarkIsTheSameBytesWhateverTheOrder(t *testing.T) {
	d := described(append(buildA(), meta[note]("example.list", "List the greetings.")))[0]
	canonical := channel.Canonical(d)
	if len(d.Calls) != 2 || strings.ContainsAny(string(canonical), " \n\t") {
		t.Errorf("the canonical description holds a space: %s", canonical)
	}
	shuffled := d
	shuffled.Calls = slices.Clone(d.Calls)
	slices.Reverse(shuffled.Calls)
	shuffled.Needs = []string{"b", "a"}
	d.Needs = []string{"a", "b"}
	if string(channel.Canonical(shuffled)) != string(channel.Canonical(d)) {
		t.Errorf("two orders of one description are two byte strings")
	}
	first := channel.Greet(channel.Build{Version: "0.42.0"}, described(buildA()))
	backward := described(buildA())
	slices.Reverse(backward)
	second := channel.Greet(channel.Build{Version: "0.42.0"}, backward)
	if string(first.Written()) != string(second.Written()) {
		t.Errorf("one hello is written two ways:\n%s\n%s", first.Written(), second.Written())
	}
}

// invariant: a channel needs another when one of its documents holds a document of the other's calls; the kernel's
// own documents make no need.
func TestAChannelNeedsTheChannelWhoseDocumentItHolds(t *testing.T) {
	needs := map[string][]string{}
	presence := schema.WordsOf(schema.Always, schema.Sometimes, schema.Fallback, schema.OneOf)
	for _, d := range describedWith(append(buildA(), meta[schema.Shape]("shapes.read", "Read a shape."), meta[struct{ S schema.Shape }]("forms.read", "Read a form.")), append(slices.Clone(lists), presence)) {
		needs[d.Channel] = d.Needs
	}
	want := map[string][]string{"example": {}, "notes": {"example"}, "shelves": {"example", "notes"}, "vault": {}, "shapes": {}, "forms": {}}
	if !reflect.DeepEqual(needs, want) {
		t.Errorf("got %v, want %v", needs, want)
	}
}

func hello(version string, metas []call.Meta) channel.Hello {
	return channel.Greet(channel.Build{Version: version, Commit: "c0ffee" + version[len(version)-1:]}, described(metas))
}

func states(v channel.Verdict) map[string]channel.State {
	said := map[string]channel.State{}
	for _, s := range v.Channels {
		said[s.Channel] = s.State
	}
	return said
}

// invariant: a channel whose marks differ is off both ways, every channel that needs it is off with it however far
// down, and nothing else is.
func TestAChannelThatNeedsAnOffChannelIsOffToo(t *testing.T) {
	here, there := hello("0.42.0", buildA()), hello("0.43.0", with(buildA(), meta[greeting]("example.read", "Read the greeting.")))
	v := channel.Compare(here, there)
	want := map[string]channel.State{"example": channel.Differs, "notes": channel.NeedsOff, "shelves": channel.NeedsOff, "vault": channel.On}
	if !v.Open() || !reflect.DeepEqual(states(v), want) {
		t.Fatalf("got refused %q and %v, want open and %v", v.Refused, states(v), want)
	}
	if v.Of("shelves").Because != "example" || v.Of("notes").Because != "example" {
		t.Errorf("the channels off with another say %q and %q", v.Of("shelves").Because, v.Of("notes").Because)
	}
	if v.On("example") || v.On("shelves") || !v.On("vault") {
		t.Errorf("a call passes where it should not, or is refused where it should pass")
	}
	if equal := channel.Compare(here, hello("0.43.0", buildA())); !equal.Open() || slices.ContainsFunc(equal.Channels, func(s channel.Status) bool { return s.State != channel.On }) {
		t.Errorf("two builds of one program: %+v", equal)
	}
}

// invariant: a guard that differs, that one side lacks, or that one side alone names a guard, refuses the whole link,
// and so does a hello of another shape; a link refused passes no call.
func TestAGuardThatDiffersRefusesTheWholeLink(t *testing.T) {
	here := hello("0.42.0", buildA())
	other := hello("0.43.0", with(buildA(), meta[struct {
		Name string `json:"name"`
		Kind string `json:"kind"`
	}]("vault.list", "List.")))
	lacking := hello("0.43.0", buildA()[:3])
	unguardedDescriptions, _ := channel.Of(buildA(), nil, nil)
	unguarded := channel.Greet(channel.Build{Version: "0.43.0"}, unguardedDescriptions)
	relinked := hello("0.43.0", buildA())
	relinked.Link = "sha256:another"
	reformatted := hello("0.43.0", buildA())
	reformatted.Spwn = channel.Format + 1
	for does, c := range map[string]struct {
		there   channel.Hello
		refused string
	}{
		"the guard differs":              {other, "vault"},
		"the guard is not in that build": {lacking, "vault"},
		"the other side guards nothing":  {unguarded, "vault"},
		"the hello's own shape differs":  {relinked, "link"},
		"the hello is of another format": {reformatted, "spwn"},
	} {
		v := channel.Compare(here, c.there)
		if v.Refused != c.refused || v.On("example") || v.On("vault") {
			t.Errorf("%s: refused %q, want %q; a call on example passes: %v", does, v.Refused, c.refused, v.On("example"))
		}
		if mirrored := channel.Compare(c.there, here); mirrored.Refused != c.refused {
			t.Errorf("%s: from the other side, refused %q", does, mirrored.Refused)
		}
	}
}

// invariant: Compare reads the same link from either side: whatever two hellos say, the verdict of one side is the
// verdict of the other, mirrored.
func TestCompareIsTheSameFromEitherSide(t *testing.T) {
	random := rand.New(rand.NewPCG(6, 2026))
	names := []string{"example", "notes", "shelves", "vault", "lamps", "link"}
	altered := func() channel.Hello {
		h := hello("0.42.0", buildA())
		for range random.IntN(6) {
			name := names[random.IntN(len(names))]
			switch random.IntN(6) {
			case 0:
				delete(h.Channels, name)
			case 1:
				h.Channels[name] = fmt.Sprintf("sha256:%d", random.IntN(3))
			case 2:
				h.Guards = append(h.Guards, name)
			case 3:
				h.Needs[name] = append(h.Needs[name], names[random.IntN(len(names))])
			case 4:
				h.Link = fmt.Sprintf("sha256:%d", random.IntN(2))
			case 5:
				h.Spwn = 1 + random.IntN(2)
			}
		}
		return h
	}
	refused, offs := 0, 0
	for range 2000 {
		a, b := altered(), altered()
		forth, back := channel.Compare(a, b), channel.Compare(b, a).Mirrored()
		if forth.Refused != back.Refused || !reflect.DeepEqual(forth.Channels, back.Channels) {
			t.Fatalf("one link read two ways:\n%+v\n%+v\nfrom\n%s\n%s", forth, back, a.Written(), b.Written())
		}
		if !forth.Open() {
			refused++
		} else if slices.ContainsFunc(forth.Channels, func(s channel.Status) bool { return s.State != channel.On }) {
			offs++
		}
	}
	if refused < 100 || offs < 100 {
		t.Errorf("the alterations refused %d links and switched a channel off on %d: too few to mean anything", refused, offs)
	}
}

// invariant: a description is held to the mark it was announced with: bytes that hash to another mark, bytes written
// another way, and a description of another channel are refused; a mark that lied trips its channel off from its
// first refused message, with every channel that needs it, and a guard that lied refuses the link.
func TestTheLyingHashIsCaught(t *testing.T) {
	d := described(buildA())[0]
	mark, canonical := channel.Mark(d), channel.Canonical(d)
	if got, err := channel.Verify("example", mark, canonical); err != nil || got.Channel != "example" {
		t.Fatalf("the true description is refused: %v", err)
	}
	for does, lie := range map[string][]byte{
		"another field":   []byte(strings.Replace(string(canonical), `"answer"`, `"answers"`, 1)),
		"spaces":          []byte(strings.Replace(string(canonical), `,`, `, `, 1)),
		"another channel": channel.Canonical(described(buildA())[1]),
	} {
		if _, err := channel.Verify("example", mark, lie); err == nil {
			t.Errorf("%s: a description that is not the one announced is read", does)
		}
	}
	if _, err := channel.Verify("notes", channel.Mark(d), canonical); err == nil {
		t.Errorf("a description of example announced as notes is read")
	}
	v := channel.Compare(hello("0.42.0", buildA()), hello("0.42.0", buildA()))
	tripped := v.Trip("notes")
	if tripped.Of("notes").State != channel.Tripped || tripped.Of("shelves").State != channel.NeedsOff || !tripped.On("example") || !tripped.Open() {
		t.Errorf("a tripped channel: %+v", tripped)
	}
	if guard := v.Trip("vault"); guard.Open() {
		t.Errorf("a guard that lied leaves the link open")
	}
}

// invariant: the hello is read in two steps: its format first, and a hello of another format is refused naming both
// formats before anything else is read; then strictly, so a word this build does not know refuses it.
func TestTheHelloIsReadFormatFirst(t *testing.T) {
	h := hello("0.42.0", buildA())
	read, err := channel.ReadHello(h.Written())
	if err != nil || !reflect.DeepEqual(read, h) {
		t.Fatalf("a hello does not read back: %v", err)
	}
	for written, says := range map[string]string{
		`{"spwn":1,"link":"sha256:x","whatever":[1]}`: "its hello is format 1, and this build reads format 3",
		`{"spwn":2,"link":"sha256:x","channels":{}}`:  "its hello is format 2, and this build reads format 3",
		`{"link":"sha256:x"}`:                         "it is no hello of spwn: its first word is not `spwn`",
		`{"spwn":3,"link":"sha256:x","extra":true}`:   `its hello is format 3 and does not read as one: json: unknown field "extra"`,
	} {
		if _, err := channel.ReadHello([]byte(written)); err == nil || err.Error() != says {
			t.Errorf("%s: got %v, want %q", written, err, says)
		}
	}
}

// invariant: the hello's bytes are pinned: a change to its shape moves the mark of the link, which this golden holds.
func TestTheHelloIsTheBytesItsGoldenHolds(t *testing.T) {
	h := channel.Greet(channel.Build{Version: "0.42.0", Commit: "52bcdb61d"}, described(buildA()[:1]))
	want := `{"spwn":3,"link":"` + channel.LinkMark() + `","build":{"version":"0.42.0","commit":"52bcdb61d"},"channels":{"example":"` + channel.Mark(described(buildA()[:1])[0]) + `"},"guards":[],"needs":{}}`
	if string(h.Written()) != want {
		t.Errorf("got:\n%s\nwant:\n%s", h.Written(), want)
	}
	if channel.LinkMark() != "sha256:"+linkPin {
		t.Errorf("the hello's shape changed: its link mark is %s. Raise `channel.Format` and pin the new mark", channel.LinkMark())
	}
}

// invariant: the page of channels says each channel's class, needs and mark, and a page committed with the same
// format and another link mark is refused until the format is raised.
func TestThePageHoldsEveryMarkAndTheFormatRisesWithTheHello(t *testing.T) {
	descriptions := described(buildA())
	page := channel.Page("demo", descriptions)
	for _, line := range []string{
		"The hello is format 3, and its link mark is `" + channel.LinkMark() + "`.",
		"- `example`: a channel of 1 call, marked `" + channel.Mark(descriptions[0]) + "`\n",
		"- `shelves`: a channel of 1 call, needs `example`, `notes`, marked `" + channel.Mark(descriptions[2]) + "`\n",
		"- `vault`: a guard of 1 call, marked `" + channel.Mark(descriptions[3]) + "`\n",
	} {
		if !strings.Contains(page, line) {
			t.Errorf("the page does not say %q:\n%s", line, page)
		}
	}
	if err := channel.Raised(page); err != nil {
		t.Errorf("the page it writes is refused: %v", err)
	}
	moved := strings.Replace(page, channel.LinkMark(), "sha256:0000", 1)
	if err := channel.Raised(moved); err == nil || !strings.Contains(err.Error(), "raise `channel.Format`") {
		t.Errorf("a hello changed in place is not refused: %v", err)
	}
	older := strings.Replace(moved, "format 3,", "format 2,", 1)
	if err := channel.Raised(older); err != nil {
		t.Errorf("a page of an older format is refused: %v", err)
	}
	newer := strings.Replace(page, "format 3,", "format 4,", 1)
	if err := channel.Raised(newer); err == nil {
		t.Error("a format lowered is not refused")
	}
}

const linkPin = "f3f4df35262a05b879631284bf021085acbb735c9c39071ef28a97da97fd5de2"

// invariant: a frame is a call and its input and nothing else: one that says which device or which place it comes
// from is refused whole, so the transport alone says who asks; an answer holds a document or a failure.
func TestAFrameIsACallAndItsInputAlone(t *testing.T) {
	f := channel.Frame{Challenge: make([]byte, channel.ChallengeSize), Count: 1, Call: "example.read", Input: json.RawMessage(`{"machine":"dev"}`)}
	if read, err := channel.ReadFrame(f.Written()); err != nil || read.Call != f.Call || string(read.Input) != string(f.Input) || read.Count != 1 {
		t.Fatalf("a frame does not read back: %+v, %v", read, err)
	}
	counted := `"challenge":"` + strings.Repeat("A", 43) + `=","count":1,`
	for _, written := range []string{
		`{` + counted + `"call":"example.read","input":{},"far":false}`,
		`{` + counted + `"call":"example.read","input":{},"from":"SHA256:x"}`,
		`{` + counted + `"call":"example.read","input":{},"device":"mini"}`,
		`{` + counted + `"input":{}}`,
		`{` + counted + `"call":"example.read","input":{}}{"call":"devices.forget"}`,
		`{"call":"example.read","input":{}}`,
		`{"challenge":"` + strings.Repeat("A", 43) + `=","count":0,"call":"example.read","input":{}}`,
		`{"challenge":"AAAA","count":1,"call":"example.read","input":{}}`,
	} {
		if _, err := channel.ReadFrame([]byte(written)); err == nil {
			t.Errorf("a frame is read: %s", written)
		}
	}
	for written, reads := range map[string]bool{
		`{"document":{"a":1}}`:                   true,
		`{"failure":{"code":"x.y","says":"no"}}`: true,
		`{}`:                                     false,
		`{"document":{},"failure":{"code":"x.y","says":"no"}}`: false,
		`{"document":{},"local":true}`:                         false,
	} {
		if _, err := channel.ReadAnswer([]byte(written)); (err == nil) != reads {
			t.Errorf("%s: read %v, %v", written, err == nil, err)
		}
	}
}

// invariant: a challenge holds one challenge's bytes exactly, a greeting a hello, a key and a proof, each read
// strictly; what a key signs for a hello is the challenge and the hello behind the link's own prefix, so a challenge
// or a hello that differs is another message.
func TestAChallengeAndAGreetingAreReadStrictly(t *testing.T) {
	drawn := make([]byte, channel.ChallengeSize)
	drawn[0] = 7
	if read, err := channel.ReadChallenge(channel.Challenge{Challenge: drawn}.Written()); err != nil || !bytes.Equal(read.Challenge, drawn) {
		t.Fatalf("a challenge does not read back: %+v, %v", read, err)
	}
	for _, written := range []string{`{"challenge":"AAAA"}`, `{}`, `{"challenge":"` + strings.Repeat("A", 43) + `=","for":"mini"}`} {
		if _, err := channel.ReadChallenge([]byte(written)); err == nil {
			t.Errorf("a challenge is read: %s", written)
		}
	}
	g := channel.Greeting{Hello: json.RawMessage(`{"spwn":3}`), Key: "ecdsa-sha2-nistp256 AAAA", Proof: []byte{1}}
	if read, err := channel.ReadGreeting(g.Written()); err != nil || read.Key != g.Key || string(read.Hello) != string(g.Hello) {
		t.Fatalf("a greeting does not read back: %+v, %v", read, err)
	}
	for _, written := range []string{`{"hello":{"spwn":3},"key":"k","proof":""}`, `{"hello":{"spwn":3},"key":"","proof":"AQ=="}`, `{"hello":{"spwn":3},"key":"k","proof":"AQ==","device":"mini"}`, `{"spwn":3}`} {
		if _, err := channel.ReadGreeting([]byte(written)); err == nil {
			t.Errorf("a greeting is read: %s", written)
		}
	}
	other := slices.Clone(drawn)
	other[1] = 1
	proved := channel.Proved(channel.Format, "ecdsa-sha2-nistp256 AAAA", "ecdsa-sha2-nistp256 BBBB", drawn, []byte("hello"))
	for name, another := range map[string][]byte{
		"another challenge": channel.Proved(channel.Format, "ecdsa-sha2-nistp256 AAAA", "ecdsa-sha2-nistp256 BBBB", other, []byte("hello")),
		"another hello":     channel.Proved(channel.Format, "ecdsa-sha2-nistp256 AAAA", "ecdsa-sha2-nistp256 BBBB", drawn, []byte("hellO")),
		"another dialer":    channel.Proved(channel.Format, "ecdsa-sha2-nistp256 CCCC", "ecdsa-sha2-nistp256 BBBB", drawn, []byte("hello")),
		"another door":      channel.Proved(channel.Format, "ecdsa-sha2-nistp256 AAAA", "ecdsa-sha2-nistp256 CCCC", drawn, []byte("hello")),
		"the keys swapped":  channel.Proved(channel.Format, "ecdsa-sha2-nistp256 BBBB", "ecdsa-sha2-nistp256 AAAA", drawn, []byte("hello")),
		"the format before": channel.Proved(channel.Format-1, "ecdsa-sha2-nistp256 AAAA", "ecdsa-sha2-nistp256 BBBB", drawn, []byte("hello")),
		"a key cut short":   channel.Proved(channel.Format, "ecdsa-sha2-nistp256 AAA", "Aecdsa-sha2-nistp256 BBBB", drawn, []byte("hello")),
	} {
		if bytes.Equal(proved, another) {
			t.Errorf("%s proves the same message", name)
		}
	}
}

func exchanged(metas ...[]call.Meta) []map[string]channel.Description {
	var sides []map[string]channel.Description
	for _, side := range metas {
		known := map[string]channel.Description{}
		for _, d := range described(side) {
			known[d.Channel] = d
		}
		sides = append(sides, known)
	}
	return sides
}

// invariant: what the owner reads names the other computer, each channel off with the first place it differs, the
// ones off with it, and that everything else works; a link refused says so, and names what refused it.
func TestTheSentenceSaysWhereTwoBuildsDiffer(t *testing.T) {
	routedA := with(buildA(), meta[routed]("example.read", "Read the greeting.", gone))
	secrets := with(buildA(), meta[struct {
		Name string `json:"name"`
		Kind string `json:"kind"`
	}]("vault.list", "List."))
	ungone := with(buildA(), meta[greeting]("example.read", "Read the greeting."))
	exampleless := buildA()[1:]
	for does, c := range map[string]struct {
		here, there []call.Meta
		trip        string
		says        string
	}{
		"the same build":                   {buildA(), buildA(), "", "Mac mini: everything works between these two Macs."},
		"a field there":                    {buildA()[:1], routedA[:1], "", "Mac mini: Example is off between these two Macs (`example.read` answers `to` there, not here); everything else works."},
		"a field here":                     {routedA[:1], buildA()[:1], "", "Mac mini: Example is off between these two Macs (`example.read` answers `to` here, not there); everything else works."},
		"a channel off with what needs it": {buildA(), ungone, "", "Mac mini: Example is off between these two Macs (`example.read` fails with `example.gone` here, not there), and Notes and Shelves are off with it; everything else works."},
		"a failure code":                   {buildA()[:1], with(buildA()[:1], meta[greeting]("example.read", "Read the greeting.")), "", "Mac mini: Example is off between these two Macs (`example.read` fails with `example.gone` here, not there); everything else works."},
		"a type":                           {buildA()[:1], with(buildA()[:1], meta[numbered]("example.read", "Read the greeting.", gone)), "", "Mac mini: Example is off between these two Macs (`example.read` answers `greeting` as number there, as text here); everything else works."},
		"a call there":                     {buildA()[:1], append(buildA()[:1:1], meta[greeting]("example.list", "List.")), "", "Mac mini: Example is off between these two Macs (`example.list` is there, not here); everything else works."},
		"a channel that build lacks":       {buildA(), exampleless, "", "Mac mini: Example, Notes and Shelves are off between these two Macs (Example: it is not in that build; Notes: it needs nothing there, `example` here; Shelves: it needs `notes` there, `example`, `notes` here); everything else works."},
		"a tripped channel":                {buildA(), buildA(), "shelves", "Mac mini: Shelves is off between these two Macs (a message of it was not the document its mark promised); everything else works."},
		"a guard":                          {buildA(), secrets, "", "Mac mini: the link is refused: Vault differs between these two Macs (`vault.list` answers `kind` there, not here); nothing passes until both run the same Vault."},
	} {
		here, there := hello("0.42.0", c.here), hello("0.43.0", c.there)
		v := channel.Compare(here, there)
		if c.trip != "" {
			v = v.Trip(c.trip)
		}
		sides := exchanged(c.here, c.there)
		if got := channel.Sentence("Mac mini", here, there, v, sides[0], sides[1]); got != c.says {
			t.Errorf("%s:\ngot:  %s\nwant: %s", does, got, c.says)
		}
	}
	relinked := hello("0.43.0", buildA())
	relinked.Link = "sha256:another"
	here := hello("0.42.0", buildA())
	if got := channel.Sentence("Mac mini", here, relinked, channel.Compare(here, relinked), nil, nil); got != "Mac mini: the link is refused: the two builds do not say hello the same way (Spwn 0.43.0 (c0ffee0) there, 0.42.0 (c0ffee0) here); nothing passes until both run the same build." {
		t.Errorf("a hello of another shape: %s", got)
	}
}

// invariant: the sentence never names a field the side it names does not have: under random fields added to one side
// or the other, a field said to be there is in that build's document alone, and one said here is in this one alone.
func TestTheSentenceNamesAFieldWhereItIs(t *testing.T) {
	random := rand.New(rand.NewPCG(30, 11))
	for range 300 {
		mine, theirs := described(buildA())[0], described(buildA())[0]
		key := fmt.Sprintf("f%d", random.IntN(50))
		target, where := &theirs, "there"
		if random.IntN(2) == 0 {
			target, where = &mine, "here"
		}
		calls := slices.Clone(target.Calls)
		calls[0].Answers.Fields = append(slices.Clone(calls[0].Answers.Fields), schema.Field{Key: key, Shape: schema.Shape{Form: "text"}, Presence: schema.Always})
		target.Calls = calls
		here := channel.Hello{Spwn: 1, Channels: map[string]string{"example": channel.Mark(mine)}}
		there := channel.Hello{Spwn: 1, Channels: map[string]string{"example": channel.Mark(theirs)}}
		said := channel.Sentence("Mac mini", here, there, channel.Compare(here, there), map[string]channel.Description{"example": mine}, map[string]channel.Description{"example": theirs})
		other := map[string]string{"there": "here", "here": "there"}[where]
		if want := fmt.Sprintf("`example.read` answers `%s` %s, not %s", key, where, other); !strings.Contains(said, want) {
			t.Fatalf("a field %s is said: %s", where, said)
		}
	}
}
