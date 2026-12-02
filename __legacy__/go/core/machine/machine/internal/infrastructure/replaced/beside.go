package replaced

import (
	"context"
	"errors"

	hypervisor "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/machine/contract"
)

// value: the engine's own hypervisor beside the released Spwn: every guest it makes, fetches, renames or boots is
// first held to the names the released Spwn holds on this Mac.
type Beside struct {
	hypervisor.Hypervisor
	Names Names
}

// invariant: no guest is made, fetched, renamed onto or booted under a name the released Spwn holds on this Mac, so
// no two programs ever run a guest of one name: the released Spwn finds the process of its machine by the disk of its
// name, and would read the other's. Each is refused `machine.released`, saying the released Spwn runs a machine of
// that name; a name whose holder cannot be read is refused `machine.host-failed`, saying why, and nothing of it
// reaches the hypervisor.
func (b Beside) Create(ctx context.Context, name, from string) (hypervisor.Made, error) {
	if err := b.Free(ctx, name); err != nil {
		return hypervisor.Made{}, err
	}
	return b.Hypervisor.Create(ctx, name, from)
}

func (b Beside) Fetch(ctx context.Context, name, source string) (hypervisor.Made, error) {
	if err := b.Free(ctx, name); err != nil {
		return hypervisor.Made{}, err
	}
	return b.Hypervisor.Fetch(ctx, name, source)
}

func (b Beside) Rename(ctx context.Context, from, to string) error {
	if err := b.Free(ctx, to); err != nil {
		return err
	}
	return b.Hypervisor.Rename(ctx, from, to)
}

func (b Beside) Start(ctx context.Context, name string, network hypervisor.Network, lockdown hypervisor.Lockdown, shares []hypervisor.Share) error {
	if err := b.Free(ctx, name); err != nil {
		return err
	}
	return b.Hypervisor.Start(ctx, name, network, lockdown, shares)
}

// value: nothing when the released Spwn holds no machine of the name on this Mac; else the refusal that says why.
func (b Beside) Free(ctx context.Context, name string) error {
	why, err := b.Names.Holds(ctx, name)
	switch {
	case err != nil:
		return contract.HostFailed.Because(name, err)
	case why != "":
		return contract.Released.Because(name, errors.New(why))
	}
	return nil
}
