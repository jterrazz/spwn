package fake

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/permissions"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract"
	"github.com/jterrazz/studio-station/apps/engine/permissions/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

func TestTheFakeProbeKeepsTheContract(t *testing.T) {
	contracttest.LocalNetwork(t, func(_ *testing.T, answer permissions.State) contract.LocalNetwork {
		w := &world.World{ThisMac: "mac-mini"}
		w.Mac("mac-mini").Permissions = map[permissions.ID]permissions.State{permissions.LocalNetwork: answer}
		return LocalNetworkOf(w, "mac-mini")
	})
}
