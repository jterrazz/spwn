package contracttest

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract"
)

type OpenPresence func(t *testing.T, answer permissions.State) contract.Presence

func Presence(t *testing.T, open OpenPresence) {
	for _, answer := range []permissions.State{permissions.Approved, permissions.CannotAskHere, permissions.Unknown} {
		t.Run("a Mac that answers "+string(answer)+" reads "+string(answer), func(t *testing.T) {
			if got := open(t, answer).Read(t.Context()); got != answer {
				t.Errorf("read %q, want %q", got, answer)
			}
		})
	}
}
