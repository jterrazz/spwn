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
	"spwn.sh/core/extension"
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
	e.needs = findings.Compose(findings.Given{
		Checks:    []findings.Check{disk},
		Machines:  func(context.Context) ([]string, error) { return []string{extension.ThisMac}, nil },
		Reporters: func() []findings.Reporter { return engine.Reporting(e.mac.Link) },
	})
	e.mac = linktest.New(t, name, "0.42.0", linktest.Option{Adds: e.needs.Calls})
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

// invariant (row 13, from S4-11's read): two engines that dial each other each list the other's own needs, read once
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
