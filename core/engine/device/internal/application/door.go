package application

import (
	"context"
	"encoding/json"

	"spwn.sh/core/engine/device/contract"
	"spwn.sh/core/kernel/call"
)

// value: a call as a far device reaches it: the same call, behind the book.
type guarded struct {
	call.Handler
	devices Devices
}

// invariant: every call a far device reaches is asked of the book first, at each invocation: a call asked with no
// key, or with a key no trusted entry holds for the call's channel, is refused before its handler runs, and the
// handler that runs knows the device by the book's name alone. A call not marked far is refused to every device the
// book admits, whatever channels it was paired for, so no device reads or changes what this Mac trusts; and so is a
// far call whose input names a path of the Mac that answers, whatever word reaches it.
func (d Devices) Door(handlers []call.Handler) []call.Handler {
	behind := make([]call.Handler, len(handlers))
	for i, handler := range handlers {
		behind[i] = guarded{Handler: handler, devices: d}
	}
	return behind
}

func (g guarded) Invoke(ctx context.Context, in json.RawMessage, each func(document any)) (any, error) {
	line, ok := contract.PresentedBy(ctx)
	if !ok {
		return nil, contract.Unpaired.Of("")
	}
	device, err := g.devices.Admit(ctx, line, g.Meta().Brick())
	if err != nil {
		return nil, err
	}
	meta := g.Meta()
	switch {
	case !meta.Far:
		return nil, contract.HereOnly.Of(device.Name + ": " + meta.Name)
	case meta.Here != nil && meta.Here(in):
		return nil, contract.HereOnly.Of(device.Name + ": " + meta.Name + ": its input names a path of the Mac that answers")
	}
	return g.Handler.Invoke(contract.Admitting(ctx, device), in, each)
}
