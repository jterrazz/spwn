package engine

import (
	"bytes"
	"context"
	"sync"
	"testing"
	"time"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

var stalled = failure.Mode{Code: "specimen.stalled", Type: failure.Failed, When: "the tool stalled", Repair: "ask it again"}

// value: what the engine was handed of one act that ended.
type handed struct {
	name string
	took time.Duration
	err  error
}

// invariant: every act that ended is handed by its name, the time it ran and what it ended on, the clock read only
// while the act holds the engine alone, so the wait for the call before it never counts; a call that asks no word is
// no act, and is handed nothing.
func TestEveryActThatEndedIsHandedWithTheTimeItRanAlone(t *testing.T) {
	one := &sync.Mutex{}
	at := time.Date(2026, 11, 30, 9, 0, 0, 0, time.UTC)
	waiting := 0
	clock := func() time.Time {
		if one.TryLock() {
			defer one.Unlock()
			waiting++
		}
		return at
	}
	var got []handed
	calls := []call.Handler{
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.slow", Summary: "Run a while, then fail.", Example: "specimen slow", Errors: []failure.Mode{stalled}, Confirm: confirmed("slow")}, func(context.Context, asking) (struct{}, error) {
			at = at.Add(50 * time.Second)
			return struct{}{}, stalled.Of("")
		}),
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.read", Summary: "Read nothing.", Example: "specimen read"}, func(context.Context, asking) (struct{}, error) {
			return struct{}{}, nil
		}),
	}
	var log bytes.Buffer
	ended := func(name string, took time.Duration, err error) { got = append(got, handed{name, took, err}) }
	handlers := Process{Calls: calls, Ended: ended, Clock: clock}.guarded(one, context.Background(), &log)
	_, _ = handlers[0].Invoke(confirmation.Given(context.Background()), nil, func(any) {})
	_, _ = handlers[1].Invoke(context.Background(), nil, func(any) {})
	if len(got) != 1 || got[0].name != "specimen.slow" || got[0].took != 50*time.Second || failure.From(got[0].err).Mode.Code != stalled.Code {
		t.Fatalf("handed %+v, want specimen.slow alone, after 50 s, on its failure", got)
	}
	if waiting != 0 {
		t.Errorf("the clock was read %d times while the act waited for the engine, want none", waiting)
	}
}
