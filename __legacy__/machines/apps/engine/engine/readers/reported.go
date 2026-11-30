package readers

import (
	"encoding/json"

	"github.com/jterrazz/studio-station/apps/engine/engine/store"
)

func (f *Far) decode(mac string, k store.Key, raw json.RawMessage) (any, error) {
	// invariant: an Overview copied from another Mac's link is held as a
	// reported one, whatever that Mac wrote in it: the store, and so every
	// page and view drawn from it, holds no line of another Mac's to run, to
	// open or to copy here. It is held under the name of the key it was
	// admitted at, as reported by the Mac its link reaches, and a need of it
	// names a machine, or carries a call, only for one that Mac's keys are
	// admitted for: itself, or a VM it lists and no other machine claims.
	v, err := decode(k.Family(), raw)
	if heard, ports := v.(macPorts); err == nil && ports {
		// invariant: the ports copied from another Mac's link are held as
		// reported ones, built here as the ports of the Mac the link reaches:
		// no field of theirs is held as that Mac wrote it.
		return heard.Reported(mac), nil
	}
	kept, overview := v.(overviewKept)
	if err != nil || !overview {
		return v, err
	}
	c := f.claims()
	kept.Summary = kept.Summary.Reported(k.Machine(), mac, func(machine string) bool {
		if machine == "" {
			return false
		}
		why, _ := c.refusal(mac, store.Of(store.FamilyOverview, machine))
		return why == ""
	})
	return kept, nil
}
