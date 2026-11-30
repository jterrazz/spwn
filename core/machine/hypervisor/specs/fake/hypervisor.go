package fake

import (
	"context"
	"errors"
	"strings"

	"spwn.sh/core/machine/hypervisor/contract"
)

// value: the hypervisor as a brick that needs it sees it, through its contract alone, over this technology: a start
// behind the Mac boots the guest with the folders it shares; a start onto the network boots it behind the Mac with
// none, has the lockdown it is handed run at the address it leased there, stops it, and boots it onto the Mac's
// interface only when the marker was read, as the brick's own sequence does; the console is every line the guest and
// the hypervisor wrote.
type Hypervisor struct{ *Technology }

func (h Hypervisor) Start(ctx context.Context, name string, network contract.Network, lockdown contract.Lockdown, shares []contract.Share) error {
	if network == contract.Behind {
		return h.Boot(ctx, name, shares)
	}
	if lockdown == nil {
		return contract.Unguarded.Of(name)
	}
	if err := h.Boot(ctx, name, nil); err != nil {
		return err
	}
	address, err := h.Address(ctx, name, contract.Behind, 0)
	if err != nil || address == "" {
		return errors.Join(contract.Unaddressed.Of(name), h.Technology.Stop(ctx, name))
	}
	marker, err := lockdown.Lock(ctx, name, address)
	if err != nil {
		return errors.Join(contract.Unlocked.Because(name, err), h.Technology.Stop(ctx, name))
	}
	if !marker.Read {
		return errors.Join(contract.Unlocked.Of(name), h.Technology.Stop(ctx, name))
	}
	if err := h.Technology.Stop(ctx, name); err != nil {
		return err
	}
	onto, err := h.Interface(ctx)
	if err != nil {
		return err
	}
	return h.boot(name, onto, "onto "+name+" "+onto+shared(shares))
}

func (h Hypervisor) Console(ctx context.Context, name string, _ int) ([]string, error) {
	console, said, err := h.Technology.Console(ctx, name)
	if err != nil {
		return nil, err
	}
	return strings.FieldsFunc(console+said, func(r rune) bool { return r == '\n' }), nil
}

func (h Hypervisor) Located(ctx context.Context, name string) (string, error) {
	for _, network := range []contract.Network{contract.Bridged, contract.Behind} {
		found, err := h.Address(ctx, name, network, 0)
		if err != nil || found != "" {
			return found, err
		}
	}
	return "", nil
}

func (Hypervisor) Opened(context.Context, []string, contract.Lockdown) ([]contract.Stopped, error) {
	return nil, nil
}
