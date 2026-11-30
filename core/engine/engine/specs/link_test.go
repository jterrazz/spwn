package specs_test

import (
	"context"
	"slices"
	"sync/atomic"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/findings"
	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/link/specs/linktest"
	permissions "spwn.sh/core/engine/permissions/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/channel"
	"spwn.sh/core/kernel/record"
)

// value: one engine of the story: its link on a build of the specimen, and the needs brick it lists what each Mac
// it dialed needs with, through the engine's own wiring.
type engineOf struct {
	mac   *linktest.Mac
	needs findings.Findings
}

func linkedEngine(t *testing.T, name string, reads *atomic.Int32) *engineOf {
	t.Helper()
	e := &engineOf{}
	disk := findings.Check{Name: "disk", Read: func(context.Context, string) ([]findings.Found, error) {
		if reads.Add(1) > 50 {
			panic("the needs of two engines ask each other in a loop")
		}
		return []findings.Found{{Says: name + " is full", Repair: "free some space"}}, nil
	}}
	shelf, book := record.InProcess(), &call.Router{}
	e.needs = findings.Compose(findings.Given{
		Checks:    []findings.Check{disk},
		Machines:  func(context.Context) ([]string, error) { return []string{extension.ThisMac}, nil },
		Peers:     book,
		Reporters: func() []findings.Reporter { return engine.Reporting(e.mac.Link) },
		Shelf:     func() record.Shelf { return shelf },
	})
	e.mac = linktest.New(t, name, "0.42.0", linktest.Option{Adds: e.needs.Calls, Tells: e.needs.Tried})
	given := call.Bind(permissions.List, func(context.Context, permissions.NoInput) (permissions.Permissions, error) {
		return permissions.Permissions{}, nil
	})
	book.List(append([]call.Handler{given}, e.mac.Devices...)...)
	return e
}

func (e *engineOf) list(t *testing.T) []string {
	t.Helper()
	for _, handler := range e.needs.Calls {
		if handler.Meta().Name != contract.List.Name {
			continue
		}
		out, err := handler.Invoke(context.Background(), []byte(`{}`), nil)
		if err != nil {
			t.Fatal(err)
		}
		var said []string
		for _, need := range out.(contract.Needs).Needs {
			said = append(said, need.From+": "+need.Says)
		}
		return said
	}
	t.Fatal("no needs.list")
	return nil
}

// invariant: two engines that dial each other each list the other's own needs, read once
// with no loop, and a third Mac one of them dialed is never relayed to the other: a Mac asked over the link answers
// its own needs alone.
func TestTwoEnginesThatDialEachOtherRelayNothing(t *testing.T) {
	var reads atomic.Int32
	studio, mini, laptop := linkedEngine(t, "studio", &reads), linkedEngine(t, "mini", &reads), linkedEngine(t, "laptop", &reads)
	studio.mac.Pair(t, mini.mac, "")
	mini.mac.Pair(t, studio.mac, "")
	mini.mac.Pair(t, laptop.mac, "")
	laptop.mac.Pair(t, mini.mac, "")
	for _, pair := range [][2]*engineOf{{studio, mini}, {mini, laptop}} {
		if _, _, errA, errB := linktest.Join(t, pair[0].mac, pair[1].mac); errA != nil || errB != nil {
			t.Fatal(errA, errB)
		}
	}
	if said, want := studio.list(t), []string{"This Mac: studio is full", "mini: mini is full"}; !slices.Equal(said, want) {
		t.Errorf("studio lists %q, want %q", said, want)
	}
	if n := reads.Load(); n != 2 {
		t.Errorf("one listing at studio read %d checks, want 2: its own and mini's", n)
	}
	if said, want := mini.list(t), []string{"This Mac: mini is full", "studio: studio is full", "laptop: laptop is full"}; !slices.Equal(said, want) {
		t.Errorf("mini lists %q, want %q", said, want)
	}
}

// invariant: Macs that list each other's needs as a build does are never said to have tried anything; a frame that
// names a call answered here alone is said at the Mac it reached, as a `bad` need of that Mac under the book's name
// of the key that sent it, and the Mac that asks that Mac over the link is never told of it.
func TestAMacThatTriedACallAnsweredHereAloneIsANeedOfTheMacItReached(t *testing.T) {
	var reads atomic.Int32
	studio, mini := linkedEngine(t, "studio", &reads), linkedEngine(t, "mini", &reads)
	studio.mac.Pair(t, mini.mac, "")
	mini.mac.Pair(t, studio.mac, "")
	if _, _, errA, errB := linktest.Join(t, studio.mac, mini.mac); errA != nil || errB != nil {
		t.Fatal(errA, errB)
	}
	honest := []string{"This Mac: studio is full", "mini: mini is full"}
	if said := studio.list(t); !slices.Equal(said, honest) {
		t.Fatalf("an honest listing: studio lists %q, want %q", said, honest)
	}
	studio.mac.Link.Serve(context.Background(), mini.mac.Line, channel.Frame{Call: contract.Clear.Name, Input: []byte(`{"id":"00000000"}`)}.Written())
	tried := "This Mac: mini tried once to reach what this Mac answers to itself alone, and nothing it sent ran"
	if said, want := studio.list(t), []string{tried, "This Mac: studio is full", "mini: mini is full"}; !slices.Equal(said, want) {
		t.Errorf("studio lists %q, want %q", said, want)
	}
	if said, want := mini.list(t), []string{"This Mac: mini is full", "studio: studio is full"}; !slices.Equal(said, want) {
		t.Errorf("mini is told what studio's book holds: %q, want %q", said, want)
	}
}
