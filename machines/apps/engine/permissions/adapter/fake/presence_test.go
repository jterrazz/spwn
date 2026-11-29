package fake

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

func TestTheFakePresenceKeepsTheContract(t *testing.T) {
	contracttest.Presence(t, func(_ *testing.T, answer permissions.State) contract.Presence {
		w := &world.World{ThisMac: "mac-mini"}
		switch answer {
		case permissions.CannotAskHere:
			w.Mac("mac-mini").Presence = world.PresenceAbsent
		case permissions.Unknown:
			w.Mac("mac-mini").Presence = world.PresenceUnreadable
		case permissions.Approved, permissions.Refused, permissions.Checking, permissions.NotAsked:
		}
		return PresenceOf(w, "mac-mini")
	})
}
