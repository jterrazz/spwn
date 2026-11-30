package peers

import (
	"context"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/findings/internal/application/gateway"
	"spwn.sh/core/kernel/call"
)

// invariant: the book is read through the device brick's contract alone, on the program's own list of calls.
type Book struct {
	Peers *call.Router
}

func (b Book) Devices(ctx context.Context) ([]gateway.Device, error) {
	listed, err := call.Ask(ctx, b.Peers, devices.List, devices.ListInput{})
	if err != nil {
		return nil, err
	}
	read := make([]gateway.Device, len(listed.Devices))
	for i, one := range listed.Devices {
		read[i] = gateway.Device{Name: one.Name, Fingerprint: one.Fingerprint}
	}
	return read, nil
}
