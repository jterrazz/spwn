package gatewaytest

import (
	"context"
	"testing"

	"spwn.sh/core/engine/engine/internal/application/gateway"
)

// invariant: every adapter of Histories passes this suite, the fake included. open answers a place that holds
// nothing, where the history `part.notes` may be kept.
func Histories(t *testing.T, open func(t *testing.T) gateway.Histories) {
	ctx := context.Background()
	said := func(t *testing.T, histories gateway.Histories, machine string) string {
		t.Helper()
		kept, err := histories.Read(ctx, "part.notes", machine)
		if err != nil {
			t.Fatal(err)
		}
		var all string
		for _, document := range kept {
			all += string(document) + " "
		}
		return all
	}

	t.Run("a history nothing was added to is empty", func(t *testing.T) {
		if all := said(t, open(t), "dev"); all != "" {
			t.Errorf("got %q", all)
		}
	})
	t.Run("documents are read in the order they were added, each machine apart", func(t *testing.T) {
		histories := open(t)
		for _, added := range [][2]string{{"dev", `{"n":1}`}, {"lab", `{"n":7}`}, {"dev", `{"n":2}`}} {
			if err := histories.Append(ctx, "part.notes", added[0], []byte(added[1]), 5); err != nil {
				t.Fatal(err)
			}
		}
		if all := said(t, histories, "dev"); all != `{"n":1} {"n":2} ` {
			t.Errorf("the history of dev: got %q", all)
		}
		if all := said(t, histories, "lab"); all != `{"n":7} ` {
			t.Errorf("the history of lab: got %q", all)
		}
	})
	t.Run("past what it keeps, the oldest is forgotten", func(t *testing.T) {
		histories := open(t)
		for _, document := range []string{`{"n":1}`, `{"n":2}`, `{"n":3}`} {
			if err := histories.Append(ctx, "part.notes", "dev", []byte(document), 2); err != nil {
				t.Fatal(err)
			}
		}
		if all := said(t, histories, "dev"); all != `{"n":2} {"n":3} ` {
			t.Errorf("got %q", all)
		}
	})
}
