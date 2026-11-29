package contracttest

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract"
)

type Evidence string

// value: what the Mac under a presence read gives it: an answer that it
// can ask, an answer that it cannot, or no answer at all.
const (
	Askable    Evidence = "askable"
	NotAskable Evidence = "not-askable"
	NoEvidence Evidence = "none"
)

type OpenPresence func(t *testing.T, e Evidence) contract.Presence

func Presence(t *testing.T, open OpenPresence) {
	// invariant: an implementation is opened over the evidence, never over the
	// state it should answer, so one that answers approved whatever its Mac
	// says fails two of the three cases.

	t.Run("a Mac that answers it can ask reads approved", func(t *testing.T) {
		if got := open(t, Askable).Read(t.Context()); got != permissions.Approved {
			t.Errorf("read %q, want approved", got)
		}
	})
	t.Run("a Mac that answers it cannot ask reads cannot ask here", func(t *testing.T) {
		if got := open(t, NotAskable).Read(t.Context()); got != permissions.CannotAskHere {
			t.Errorf("read %q, want cannot-ask-here", got)
		}
	})
	t.Run("a Mac that gives no answer reads unknown, never approved", func(t *testing.T) {
		if got := open(t, NoEvidence).Read(t.Context()); got != permissions.Unknown {
			t.Errorf("read %q, want unknown", got)
		}
	})
}
