package macos

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract/contracttest"
)

func TestThePresenceReadKeepsTheContract(t *testing.T) {
	contracttest.Presence(t, func(_ *testing.T, answer permissions.State) contract.Presence {
		return Presence{Askable: func() (bool, bool) {
			return answer == permissions.Approved, answer != permissions.Unknown
		}}
	})
}
