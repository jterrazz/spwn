package contracttest

import (
	"context"
	"testing"

	"spwn.sh/core/machine/engine/internal/application/contract"
)

// invariant: every adapter of Histories passes this suite, the fake included. open answers a place that holds
// nothing.
func Histories(t *testing.T, open func(t *testing.T) contract.Histories) {
	ctx := context.Background()
	said := func(t *testing.T, histories contract.Histories, history string) string {
		t.Helper()
		kept, err := histories.Read(ctx, history)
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
		if all := said(t, open(t), "part/dev/notes"); all != "" {
			t.Errorf("got %q", all)
		}
	})
	t.Run("documents are read in the order they were added, each history apart", func(t *testing.T) {
		histories := open(t)
		for _, added := range [][2]string{{"part/dev/notes", `{"n":1}`}, {"part/lab/notes", `{"n":7}`}, {"part/dev/notes", `{"n":2}`}} {
			if err := histories.Append(ctx, added[0], []byte(added[1]), 5); err != nil {
				t.Fatal(err)
			}
		}
		if all := said(t, histories, "part/dev/notes"); all != `{"n":1} {"n":2} ` {
			t.Errorf("the history of dev: got %q", all)
		}
		if all := said(t, histories, "part/lab/notes"); all != `{"n":7} ` {
			t.Errorf("the history of lab: got %q", all)
		}
	})
	t.Run("past what it keeps, the oldest is forgotten", func(t *testing.T) {
		histories := open(t)
		for _, document := range []string{`{"n":1}`, `{"n":2}`, `{"n":3}`} {
			if err := histories.Append(ctx, "part/dev/notes", []byte(document), 2); err != nil {
				t.Fatal(err)
			}
		}
		if all := said(t, histories, "part/dev/notes"); all != `{"n":2} {"n":3} ` {
			t.Errorf("got %q", all)
		}
	})
}
