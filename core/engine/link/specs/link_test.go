package specs

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/device/specs/fake"
	"spwn.sh/core/engine/link"
	"spwn.sh/core/engine/link/contract"
	"spwn.sh/core/engine/link/specs/linktest"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

func code(err error) failure.Code {
	if err == nil {
		return ""
	}
	return failure.From(err).Mode.Code
}

// value: two Macs paired both ways, every channel, b on the build the options make of a.
func pairedBuilds(t *testing.T, options ...linktest.Option) (a, b *linktest.Mac) {
	t.Helper()
	a, b = linktest.New(t, "studio", "0.42.0"), linktest.New(t, "mini", "0.41.0", options...)
	a.Pair(t, b, "")
	b.Pair(t, a, "")
	return a, b
}

func ask(a *linktest.Mac, peer *link.Peer, name string) (json.RawMessage, error) {
	var out json.RawMessage
	err := a.Link.Ask(context.Background(), peer, name, linktest.NoInput{}, &out)
	return out, err
}

func state(peer *link.Peer, family string) channel.State {
	return peer.Verdict().Of(family).State
}

// invariant: two equal builds open the link with every channel on, both ways.
func TestTwoEqualBuildsTalkOnEveryChannel(t *testing.T) {
	a, b := pairedBuilds(t)
	ab, ba, errA, errB := linktest.Join(t, a, b)
	if errA != nil || errB != nil {
		t.Fatalf("the link is refused: %v, %v", errA, errB)
	}
	for _, family := range []string{"notes", "shelves", "weather", "vault", "whoami"} {
		if state(ab, family) != channel.On || state(ba, family) != channel.On {
			t.Errorf("%s is %s from a, %s from b", family, state(ab, family), state(ba, family))
		}
	}
	if out, err := ask(a, ab, "notes.read"); err != nil || string(out) != `{"text":"milk"}` {
		t.Errorf("a far call between equal builds: %s, %v", out, err)
	}
}

// invariant: a plain channel that differs is off both ways, and so is every channel that needs
// it; a call on one is refused before a frame leaves, no handler runs on either side, and every other channel
// answers.
func TestAChannelThatDiffersIsOffBothWaysWithWhatNeedsIt(t *testing.T) {
	a, b := pairedBuilds(t, linktest.Option{Alters: "notes"})
	ab, ba, errA, errB := linktest.Join(t, a, b)
	if errA != nil || errB != nil {
		t.Fatalf("a plain channel refused the link: %v, %v", errA, errB)
	}
	for _, peer := range []*link.Peer{ab, ba} {
		if state(peer, "notes") != channel.Differs || state(peer, "shelves") == channel.On || state(peer, "weather") != channel.On {
			t.Errorf("notes %s, shelves %+v, weather %s", state(peer, "notes"), peer.Verdict().Of("shelves"), state(peer, "weather"))
		}
	}
	for _, name := range []string{"notes.read", "shelves.read"} {
		if _, err := ask(a, ab, name); code(err) != contract.Off.Code {
			t.Errorf("%s asked from a: %v", name, err)
		}
		if _, err := ask(b, ba, name); code(err) != contract.Off.Code {
			t.Errorf("%s asked from b: %v", name, err)
		}
	}
	if _, err := ask(a, ab, "weather.read"); err != nil {
		t.Errorf("a channel that needs nothing off went down with it: %v", err)
	}
	if ran := slices.Concat(a.Ran.Names(), b.Ran.Names()); len(ran) != 1 || ran[0] != "weather.read" {
		t.Errorf("handlers ran: %v", ran)
	}
}

// invariant: on the door's side, a frame sent past a dialer's own check, on a channel the door holds off, is
// refused at the door before its handler runs, with the sentence that names what differs.
func TestTheDoorRefusesACallOnAChannelItHoldsOff(t *testing.T) {
	a, b := pairedBuilds(t, linktest.Option{Alters: "notes"})
	if _, _, errA, _ := linktest.Join(t, a, b); errA != nil {
		t.Fatal(errA)
	}
	answer := a.Forge(b, a.Line, "notes.read", `{}`)
	if answer.Failure == nil || answer.Failure.Code != string(contract.Off.Code) || !strings.Contains(answer.Failure.Says, "Notes") {
		t.Errorf("the door answered %+v", answer)
	}
	if ran := b.Ran.Names(); len(ran) != 0 {
		t.Errorf("handlers ran: %v", ran)
	}
}

// invariant: a guard that differs refuses the whole link on both sides, and no call passes, whatever its
// channel.
func TestAGuardThatDiffersRefusesTheWholeLink(t *testing.T) {
	a, b := pairedBuilds(t, linktest.Option{Alters: "vault"})
	ab, ba, errA, errB := linktest.Join(t, a, b)
	if code(errA) != contract.Refused.Code || code(errB) != contract.Refused.Code {
		t.Fatalf("a guard that differs: %v, %v", errA, errB)
	}
	if !strings.Contains(errA.Error(), "Vault differs between these two Macs") {
		t.Errorf("the refusal says %q", errA)
	}
	for _, name := range []string{"weather.read", "vault.read", "whoami.read"} {
		if _, err := ask(a, ab, name); code(err) != contract.Off.Code {
			t.Errorf("%s passed a refused link from a: %v", name, err)
		}
		if _, err := ask(b, ba, name); code(err) != contract.Off.Code {
			t.Errorf("%s passed a refused link from b: %v", name, err)
		}
		answer := a.Forge(b, a.Line, name, `{}`)
		if answer.Failure == nil || answer.Failure.Code != string(contract.Refused.Code) {
			t.Errorf("%s passed b's door on a refused link: %+v", name, answer)
		}
	}
	if len(a.Link.Peers()) != 0 || len(a.Ran.Names())+len(b.Ran.Names()) != 0 {
		t.Errorf("a refused link is a peer, or ran a handler")
	}
}

// invariant: where a mark differs, each side asks the other build's description of that channel, `link.describe`,
// at the hello, and its sentence names the first place the two part, from its own side, a guard's too; the door
// answers a description on a link a guard refused, and refuses a channel its build does not describe.
func TestEachSideSaysWhereAChannelDiffersFromTheOthersDescription(t *testing.T) {
	a, b := pairedBuilds(t, linktest.Option{Alters: "notes"})
	ab, ba, _, _ := linktest.Join(t, a, b)
	if _, err := ask(a, ab, "notes.read"); !strings.Contains(fmt.Sprint(err), "`notes.read` answers `pinned` there, not here") {
		t.Errorf("a says: %v", err)
	}
	if _, err := ask(b, ba, "notes.read"); !strings.Contains(fmt.Sprint(err), "`notes.read` answers `pinned` here, not there") {
		t.Errorf("b says: %v", err)
	}
	g, h := pairedBuilds(t, linktest.Option{Alters: "vault"})
	_, _, errG, errH := linktest.Join(t, g, h)
	for _, err := range []error{errG, errH} {
		if code(err) != contract.Refused.Code || !strings.Contains(err.Error(), "`vault.read` answers `granted` as") {
			t.Errorf("a guard refused says: %v", err)
		}
	}
	for channelAsked, want := range map[string]string{"vault": "", "weather": "", "ghost": string(contract.Undescribed.Code)} {
		answer := g.Forge(h, g.Line, channel.Describing, `{"channel":"`+channelAsked+`"}`)
		var description channel.Description
		switch {
		case want != "":
			if answer.Failure == nil || answer.Failure.Code != want {
				t.Errorf("%s: %+v", channelAsked, answer)
			}
		case channel.Strict(answer.Document, &description) != nil || description.Channel != channelAsked:
			t.Errorf("%s is described as %+v", channelAsked, answer)
		}
	}
	if ran := slices.Concat(a.Ran.Names(), b.Ran.Names(), g.Ran.Names(), h.Ran.Names()); len(ran) != 0 {
		t.Errorf("a description ran a handler: %v", ran)
	}
}

// invariant: a channel one build lacks is off, "not in that build", and the rest stays on.
func TestAChannelOnOneSideAloneIsOffAndTheRestOn(t *testing.T) {
	a, b := pairedBuilds(t, linktest.Option{Lacks: "weather"})
	ab, ba, errA, errB := linktest.Join(t, a, b)
	if errA != nil || errB != nil {
		t.Fatal(errA, errB)
	}
	if state(ab, "weather") != channel.AbsentThere || state(ba, "weather") != channel.AbsentHere {
		t.Errorf("weather is %s from a, %s from b", state(ab, "weather"), state(ba, "weather"))
	}
	if _, err := ask(a, ab, "notes.read"); err != nil {
		t.Errorf("a channel both hold: %v", err)
	}
}

// invariant: a build that announces A's mark and answers another shape is caught by the strict reading of
// its first answer: that channel trips off, with every channel that needs it, and the rest stays on.
func TestAMarkThatLiesTripsItsChannelAtTheFirstAnswer(t *testing.T) {
	a, b := pairedBuilds(t, linktest.Option{Lies: "notes"})
	ab, _, errA, _ := linktest.Join(t, a, b)
	if errA != nil || state(ab, "notes") != channel.On {
		t.Fatalf("the lying mark is not believed at the hello: %v, %s", errA, state(ab, "notes"))
	}
	var note linktest.Note
	if err := a.Link.Ask(context.Background(), ab, "notes.read", linktest.NoInput{}, &note); code(err) != contract.BadFrame.Code {
		t.Fatalf("the lying answer: %+v, %v", note, err)
	}
	if state(ab, "notes") != channel.Tripped || state(ab, "shelves") != channel.NeedsOff {
		t.Errorf("notes %s, shelves %s", state(ab, "notes"), state(ab, "shelves"))
	}
	if _, err := ask(a, ab, "notes.read"); code(err) != contract.Off.Code {
		t.Errorf("a tripped channel is asked again: %v", err)
	}
	if _, err := ask(a, ab, "weather.read"); err != nil {
		t.Errorf("the rest went down with the lie: %v", err)
	}
}

// invariant: an updated build is on again at the next hello, with nothing restarted.
func TestAnUpdatedBuildIsOnAtTheNextHello(t *testing.T) {
	a, b := pairedBuilds(t, linktest.Option{Alters: "notes"})
	ab, _, _, _ := linktest.Join(t, a, b)
	if state(ab, "notes") != channel.Differs {
		t.Fatal(state(ab, "notes"))
	}
	again := linktest.New(t, "mini", "0.42.0")
	again.Pair(t, a, "")
	a.Forget(t, "mini")
	a.Pair(t, again, "")
	ab, _, err, _ := linktest.Join(t, a, again)
	if err != nil || state(ab, "notes") != channel.On {
		t.Errorf("after the update: %v, %s", err, state(ab, "notes"))
	}
	if _, err := ask(a, ab, "notes.read"); err != nil {
		t.Errorf("a call on the channel back on: %v", err)
	}
}

// invariant: three builds, A and B differing and A and C equal: C's channel stays on, and nothing of B
// reaches C through A.
func TestThreeBuildsAndNothingRelayed(t *testing.T) {
	a, b := pairedBuilds(t, linktest.Option{Alters: "notes"})
	c := linktest.New(t, "laptop", "0.42.0")
	a.Pair(t, c, "")
	c.Pair(t, a, "")
	ab, _, _, _ := linktest.Join(t, a, b)
	ac, _, errC, _ := linktest.Join(t, a, c)
	if errC != nil || state(ac, "notes") != channel.On || state(ab, "notes") != channel.Differs {
		t.Fatalf("a to c: %v, notes %s; a to b: %s", errC, state(ac, "notes"), state(ab, "notes"))
	}
	answer := b.Forge(c, b.Line, "notes.read", `{}`)
	if answer.Failure == nil || answer.Failure.Code != string(devices.Unpaired.Code) {
		t.Errorf("b reached c with no pairing: %+v", answer)
	}
}

// invariant: a frame that says it is local, or which device it comes from, is refused whole at the door.
func TestAFrameThatSaysWhereItComesFromIsRefused(t *testing.T) {
	a, b := pairedBuilds(t)
	if _, _, err, _ := linktest.Join(t, a, b); err != nil {
		t.Fatal(err)
	}
	for _, frame := range []string{
		`{"call":"whoami.read","input":{},"far":false}`,
		`{"call":"whoami.read","input":{},"local":true}`,
		`{"call":"whoami.read","input":{},"from":"` + b.Line + `"}`,
	} {
		answer, _ := channel.ReadAnswer(b.Link.Serve(context.Background(), a.Line, []byte(frame)))
		if answer.Failure == nil || answer.Failure.Code != string(contract.BadFrame.Code) {
			t.Errorf("%s: %+v", frame, answer)
		}
	}
	if ran := b.Ran.Names(); len(ran) != 0 {
		t.Errorf("handlers ran: %v", ran)
	}
}

// invariant: who asks is the key the transport proved, known by the name this Mac's book gave it: a far
// Mac cannot ask under another device's name, and a key no book holds is refused before anything is read.
func TestAFarMacAsksUnderItsOwnNameAlone(t *testing.T) {
	a, b := pairedBuilds(t)
	c := linktest.New(t, "laptop", "0.42.0")
	b.Pair(t, c, "")
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if out, err := ask(a, ab, "whoami.read"); err != nil || string(out) != `{"device":"studio"}` {
		t.Errorf("b reads a as %s, %v", out, err)
	}
	stranger := linktest.New(t, "stranger", "0.42.0")
	if _, err := b.Link.Greet(context.Background(), stranger.Line, nil); code(err) != devices.Unpaired.Code {
		t.Errorf("a key b never paired said hello: %v", err)
	}
	renamed := strings.Fields(a.Line)[0] + " " + strings.Fields(a.Line)[1] + " laptop"
	answer := a.Forge(b, renamed, "whoami.read", `{}`)
	if string(answer.Document) != `{"device":"studio"}` {
		t.Errorf("a key that names itself laptop is read as %+v", answer)
	}
}

// invariant: a call not marked far is refused at the door before its handler runs, whatever the device was
// paired for, and so is a call of the book.
func TestALocalCallIsNeverReachedThroughTheLink(t *testing.T) {
	a, b := pairedBuilds(t)
	if _, _, err, _ := linktest.Join(t, a, b); err != nil {
		t.Fatal(err)
	}
	for name, refused := range map[string]failure.Code{"notes.reset": contract.Local.Code, "devices.forget": contract.Local.Code, "devices.list": contract.Local.Code} {
		answer := a.Forge(b, a.Line, name, `{"device":"studio"}`)
		if answer.Failure == nil || answer.Failure.Code != string(refused) {
			t.Errorf("%s: %+v", name, answer)
		}
	}
	if ran := b.Ran.Names(); len(ran) != 0 {
		t.Errorf("handlers ran: %v", ran)
	}
	if _, err := linktest.Ask(b.Devices, "devices.show", devices.ShowInput{Device: "studio"}); err != nil {
		t.Errorf("the book lost a device to a far call: %v", err)
	}
}

// value: what the specimen's far fetch reads: a file of the Mac that answers by its path, or a note of a shelf as
// `shelf:<note>`.
type Fetch struct {
	From string `json:"from" call:"argument" help:"a path of this Mac, or shelf:<note>"`
}

// invariant: a far call whose input names a path of the Mac that answers is refused at the door as `link.local`
// before its handler runs, on a channel the device was paired for, with the word given at the door or not, and so is
// an input that does not read; the same call naming no path of this Mac is answered, accuses nobody, and asked at this
// Mac it runs as it always did.
func TestAPathOfThisMacIsNeverReachedThroughTheLink(t *testing.T) {
	var fetched []string
	fetch := call.Bind(call.Declaration[Fetch, linktest.Note]{
		Name:    "files.fetch",
		Summary: "Fetch a file, or a note of a shelf.",
		Example: "files fetch shelf:milk",
		Far:     true,
		Here:    func(in Fetch) bool { return !strings.HasPrefix(in.From, "shelf:") },
	}, func(_ context.Context, in Fetch) (linktest.Note, error) {
		fetched = append(fetched, in.From)
		return linktest.Note{Text: in.From}, nil
	})
	adds := linktest.Option{Adds: []call.Handler{fetch}}
	a, b := linktest.New(t, "studio", "0.42.0", adds), linktest.New(t, "mini", "0.42.0", adds)
	a.Pair(t, b, "")
	b.Pair(t, a, "")
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	var out linktest.Note
	if err := a.Link.Ask(context.Background(), ab, "files.fetch", Fetch{From: "shelf:milk"}, &out); err != nil || out.Text != "shelf:milk" {
		t.Errorf("a far fetch that names no path of this Mac: %+v, %v", out, err)
	}
	for _, input := range []string{`{"from":"/proof/someone/Documents/report.pdf"}`, `{"from":"report.pdf"}`, `{}`, `{"from":1}`} {
		answer := a.Forge(b, a.Line, "files.fetch", input)
		if answer.Failure == nil || answer.Failure.Code != string(contract.Local.Code) {
			t.Errorf("%s: %+v", input, answer)
		}
	}
	given, err := channel.ReadAnswer(b.Link.Serve(confirmation.Given(context.Background()), a.Line, a.Counted(b, "files.fetch", `{"from":"/proof/someone/.zshrc"}`)))
	if err != nil || given.Failure == nil || given.Failure.Code != string(contract.Local.Code) {
		t.Errorf("a path of this Mac with the word given at the door: %+v, %v", given, err)
	}
	if tried := b.Tried.Devices(); len(tried) != 0 {
		t.Errorf("a far call refused for its path accused %+v", tried)
	}
	if !slices.Equal(fetched, []string{"shelf:milk"}) {
		t.Fatalf("the link fetched %v; want shelf:milk alone", fetched)
	}
	if _, err := fetch.Invoke(context.Background(), json.RawMessage(`{"from":"/proof/someone/Documents/report.pdf"}`), nil); err != nil {
		t.Errorf("a path of this Mac asked at this Mac: %v", err)
	}
}

// invariant: a frame that reaches nothing this Mac holds accuses nobody: a call this Mac does not have, a far call of
// a channel the device was not paired for, a frame refused whole, a far call asked as a build asks it, and a key no book
// holds. A frame that names a call answered at this Mac alone is told once per frame, as the device the proved key
// is, under the book's name and fingerprint, whatever name its key line gives itself.
func TestOnlyACallAnsweredHereAloneSaysADeviceTried(t *testing.T) {
	a, b := linktest.New(t, "studio", "0.42.0"), linktest.New(t, "mini", "0.42.0")
	a.Pair(t, b, "")
	b.Pair(t, a, "weather")
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := ask(a, ab, "weather.read"); err != nil {
		t.Fatal(err)
	}
	serve := func(line, name, input, extra string) {
		frame := a.Counted(b, name, input)
		if extra != "" {
			frame = append([]byte(`{`+extra+`,`), frame[1:]...)
		}
		b.Link.Serve(context.Background(), line, frame)
	}
	serve(a.Line, "notes.erase", `{}`, "")
	serve(a.Line, "notes.read", `{}`, "")
	serve(a.Line, "notes.reset", `{}`, `"local":true`)
	serve(a.Line, "devices.forget", `{"device":"studio"}`, `"from":"`+b.Line+`"`)
	serve(linktest.New(t, "stranger", "0.42.0").Line, "notes.reset", `{}`, "")
	if tried := b.Tried.Devices(); len(tried) != 0 {
		t.Fatalf("a frame that reaches nothing here accused %+v", tried)
	}
	renamed := strings.Fields(a.Line)[0] + " " + strings.Fields(a.Line)[1] + " laptop"
	serve(a.Line, "notes.reset", `{}`, "")
	serve(renamed, "devices.forget", `{"device":"studio"}`, "")
	shown, err := linktest.Ask(b.Devices, "devices.show", devices.ShowInput{Device: "studio"})
	if err != nil {
		t.Fatal(err)
	}
	fingerprint := shown.(devices.Shown).Fingerprint
	tried := b.Tried.Devices()
	if len(tried) != 2 || tried[0].Name != "studio" || tried[1].Name != "studio" || tried[0].Fingerprint != fingerprint || tried[1].Fingerprint != fingerprint {
		t.Errorf("two frames of calls answered here alone told %+v, want studio %s twice", tried, fingerprint)
	}
	if ran := b.Ran.Names(); !slices.Equal(ran, []string{"weather.read"}) {
		t.Errorf("handlers ran: %v", ran)
	}
}

// invariant: a frame that comes after its device was forgotten is refused, the link holds
// nothing of it from then on, and a peer whose channel goes off answers nothing of it in the same tick.
func TestALateFrameAfterAForgetIsRefused(t *testing.T) {
	a, b := pairedBuilds(t)
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	b.Forget(t, "studio")
	if _, err := ask(a, ab, "whoami.read"); code(err) != contract.Answered.Code || !strings.Contains(err.Error(), "device.unpaired") {
		t.Errorf("a late frame: %v", err)
	}
	b.Pair(t, a, "")
	answer := a.Forge(b, a.Line, "whoami.read", `{}`)
	if answer.Failure == nil || answer.Failure.Code != string(contract.Unopened.Code) {
		t.Errorf("a device paired again is answered on the hello of before: %+v", answer)
	}
	a.Forget(t, "mini")
	if _, err := ask(a, ab, "whoami.read"); err == nil {
		t.Error("a peer forgotten here is still asked")
	}
	if len(a.Link.Peers()) != 0 {
		t.Errorf("a forgotten device is still a peer: %d", len(a.Link.Peers()))
	}
}

// invariant: a frame is answered once: the same bytes sent again are refused as `link.replayed` before the call is
// looked at, and its handler ran once; a frame counted at or below the last one received is refused the same way.
func TestAFrameReplayedIsRefused(t *testing.T) {
	a, b := pairedBuilds(t)
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := ask(a, ab, "whoami.read"); err != nil {
		t.Fatal(err)
	}
	sent := a.Wires["mini"].Sent()
	replayed, _ := channel.ReadAnswer(b.Link.Serve(context.Background(), a.Line, sent[len(sent)-1]))
	if replayed.Failure == nil || replayed.Failure.Code != string(contract.Replayed.Code) {
		t.Errorf("a frame sent again: %+v", replayed)
	}
	uncounted, _ := channel.ReadAnswer(b.Link.Serve(context.Background(), a.Line, []byte(`{"call":"whoami.read","input":{}}`)))
	if uncounted.Failure == nil || uncounted.Failure.Code != string(contract.BadFrame.Code) {
		t.Errorf("a frame of the format before, uncounted: %+v", uncounted)
	}
	if ran := b.Ran.Names(); len(ran) != 1 {
		t.Errorf("handlers ran: %v", ran)
	}
	if _, err := ask(a, ab, "whoami.read"); err != nil {
		t.Errorf("the next frame of the link: %v", err)
	}
}

// invariant: a frame belongs to the hello it follows: once the dialer says hello again, a frame of the earlier hello
// is refused as `link.replayed`, whatever its count.
func TestAFrameOfAnEarlierHelloIsRefused(t *testing.T) {
	a, b := pairedBuilds(t)
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := ask(a, ab, "whoami.read"); err != nil {
		t.Fatal(err)
	}
	earlier := a.Wires["mini"].Sent()
	if _, err := a.Dial(b); err != nil {
		t.Fatal(err)
	}
	replayed, _ := channel.ReadAnswer(b.Link.Serve(context.Background(), a.Line, earlier[len(earlier)-1]))
	if replayed.Failure == nil || replayed.Failure.Code != string(contract.Replayed.Code) || !strings.Contains(replayed.Failure.Says, "earlier hello") {
		t.Errorf("a frame of the hello before: %+v", replayed)
	}
}

// invariant: the first word of a key is a hello signed for a challenge its door drew: a key the book never paired is
// drawn none; a hello with no challenge, one answering a challenge already answered, one that names another key than
// the one the transport proved, one signed by another key, and one signed for another door or for the format before
// are refused as `link.unproved`, unread, and leave no session.
func TestAHelloIsProvedByTheKeyTheTransportProved(t *testing.T) {
	a, b := pairedBuilds(t)
	c := linktest.New(t, "laptop", "0.42.0")
	b.Pair(t, c, "")
	ctx := context.Background()
	hello := a.Hello
	stranger := linktest.New(t, "stranger", "0.42.0")
	if _, err := b.Link.Challenge(ctx, stranger.Line); code(err) != devices.Unpaired.Code {
		t.Errorf("a key b never paired was drawn a challenge: %v", err)
	}
	signed := func(line string, key *fake.Key, challenge []byte) []byte {
		return linktest.Greeting(channel.Format, hello, line, key, b.Line, challenge)
	}
	if _, err := b.Link.Greet(ctx, a.Line, signed(a.Line, a.Key, nil)); code(err) != contract.Unproved.Code {
		t.Errorf("a hello with no challenge drawn: %v", err)
	}
	drawn := func() []byte {
		raw, err := b.Link.Challenge(ctx, a.Line)
		if err != nil {
			t.Fatal(err)
		}
		read, _ := channel.ReadChallenge(raw)
		return read.Challenge
	}
	for name, greeting := range map[string]func(challenge []byte) []byte{
		"a hello that names laptop's key":      func(challenge []byte) []byte { return signed(c.Line, a.Key, challenge) },
		"a hello signed by laptop's key":       func(challenge []byte) []byte { return signed(a.Line, c.Key, challenge) },
		"a hello signed for another challenge": func([]byte) []byte { return signed(a.Line, a.Key, make([]byte, channel.ChallengeSize)) },
		"a hello signed for laptop's door": func(challenge []byte) []byte {
			return linktest.Greeting(channel.Format, hello, a.Line, a.Key, c.Line, challenge)
		},
		"a hello signed for the format before": func(challenge []byte) []byte {
			return linktest.Greeting(channel.Format-1, hello, a.Line, a.Key, b.Line, challenge)
		},
	} {
		if answered, err := b.Link.Greet(ctx, a.Line, greeting(drawn())); code(err) != contract.Unproved.Code || answered != nil {
			t.Errorf("%s: %s, %v", name, answered, err)
		}
	}
	challenge := drawn()
	if _, err := b.Link.Greet(ctx, a.Line, signed(a.Line, a.Key, challenge)); err != nil {
		t.Fatalf("a hello proved: %v", err)
	}
	if _, err := b.Link.Greet(ctx, a.Line, signed(a.Line, a.Key, challenge)); code(err) != contract.Unproved.Code {
		t.Errorf("a challenge answered twice: %v", err)
	}
	if answer := a.Forge(b, a.Line, "whoami.read", `{}`); answer.Failure == nil || answer.Failure.Code != string(contract.Unopened.Code) {
		t.Errorf("an unproved hello left a session: %+v", answer)
	}
	if ran := b.Ran.Names(); len(ran) != 0 {
		t.Errorf("handlers ran: %v", ran)
	}
}

// invariant: a dialer that rewrites its signed greeting in flight, to another key or to a hello of the format
// before, which counted no frame, is refused: the rewrite breaks the signature, and a hello of the format before,
// signed whole, is refused by its format.
func TestADowngradedHelloIsRefused(t *testing.T) {
	a, b := pairedBuilds(t)
	ctx := context.Background()
	older := []byte(`{"spwn":2,"link":"sha256:x"}`)
	wire := &linktest.Wire{From: a.Line, To: b, Reword: func(greeting []byte) []byte {
		read, _ := channel.ReadGreeting(greeting)
		read.Hello = older
		return read.Written()
	}}
	if _, err := a.Link.Dial(ctx, b.Line, wire); code(err) != contract.Refused.Code || !strings.Contains(err.Error(), "link.unproved") {
		t.Errorf("a hello downgraded in flight: %v", err)
	}
	raw, err := b.Link.Challenge(ctx, a.Line)
	if err != nil {
		t.Fatal(err)
	}
	drawn, _ := channel.ReadChallenge(raw)
	if _, err := b.Link.Greet(ctx, a.Line, linktest.Greeting(channel.Format, older, a.Line, a.Key, b.Line, drawn.Challenge)); code(err) != contract.Refused.Code || !strings.Contains(err.Error(), "its hello is format 2, and this build reads format 3") {
		t.Errorf("a hello of the format before, signed: %v", err)
	}
	if answer := a.Forge(b, a.Line, "whoami.read", `{}`); answer.Failure == nil || answer.Failure.Code != string(contract.Refused.Code) {
		t.Errorf("a frame after a hello of the format before: %+v", answer)
	}
	uncounted, _ := channel.ReadAnswer(b.Link.Serve(ctx, a.Line, []byte(`{"call":"whoami.read","input":{}}`)))
	if uncounted.Failure == nil || uncounted.Failure.Code != string(contract.Refused.Code) {
		t.Errorf("a frame of the format before: %+v", uncounted)
	}
	if ran := b.Ran.Names(); len(ran) != 0 {
		t.Errorf("handlers ran: %v", ran)
	}
}

// invariant: a device paired for some channels reaches those alone, through the book's door behind the link.
func TestADeviceReachesTheChannelsItWasPairedForAlone(t *testing.T) {
	a, b := linktest.New(t, "studio", "0.42.0"), linktest.New(t, "mini", "0.42.0")
	a.Pair(t, b, "")
	b.Pair(t, a, "weather")
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := ask(a, ab, "weather.read"); err != nil {
		t.Errorf("a channel it was paired for: %v", err)
	}
	if _, err := ask(a, ab, "notes.read"); code(err) != contract.Answered.Code || !strings.Contains(err.Error(), "device.channel-off") {
		t.Errorf("a channel it was not paired for: %v", err)
	}
}
