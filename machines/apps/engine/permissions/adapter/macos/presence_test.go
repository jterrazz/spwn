package macos

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/permissions/contract"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract/contracttest"
)

func TestThePresenceReadKeepsTheContract(t *testing.T) {
	contracttest.Presence(t, func(_ *testing.T, e contracttest.Evidence) contract.Presence {
		return Presence{Askable: func() (bool, bool) {
			switch e {
			case contracttest.Askable:
				return true, true
			case contracttest.NotAskable:
				return false, true
			case contracttest.NoEvidence:
			}
			// invariant: a build that cannot reach LocalAuthentication may
			// answer anything in its first value: only known counts.
			return true, false
		}}
	})
}
