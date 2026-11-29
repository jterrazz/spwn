package fake

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/permissions/contract"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

func TestTheFakePresenceKeepsTheContract(t *testing.T) {
	contracttest.Presence(t, func(_ *testing.T, e contracttest.Evidence) contract.Presence {
		w := &world.World{ThisMac: "mac-mini"}
		switch e {
		case contracttest.Askable:
			w.Mac("mac-mini").Presence = world.PresenceGiven
		case contracttest.NotAskable:
			w.Mac("mac-mini").Presence = world.PresenceAbsent
		case contracttest.NoEvidence:
		}
		return PresenceOf(w, "mac-mini")
	})
}
