package fake

import (
	"context"
	"strings"

	"spwn.sh/core/machine/hypervisor/contract"
)

// value: the hypervisor as a brick that needs it sees it, through its contract alone, over this technology: a start
// boots the guest behind the Mac with the folders it shares, the only network a proof of another brick takes, and the
// console is every line the guest and the hypervisor wrote.
type Hypervisor struct{ *Technology }

func (h Hypervisor) Start(ctx context.Context, name string, _ contract.Network, _ contract.Lockdown, shares []contract.Share) error {
	return h.Boot(ctx, name, shares)
}

func (h Hypervisor) Console(ctx context.Context, name string, _ int) ([]string, error) {
	console, said, err := h.Technology.Console(ctx, name)
	if err != nil {
		return nil, err
	}
	return strings.FieldsFunc(console+said, func(r rune) bool { return r == '\n' }), nil
}

func (Hypervisor) Opened(context.Context, []string, contract.Lockdown) ([]contract.Stopped, error) {
	return nil, nil
}
