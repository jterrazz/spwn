package application

import (
	"context"
	"slices"
	"strings"

	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: how the owner's ssh reaches a machine this Mac's engine made: the print of the host key pinned for it, empty
// when none is, the address it runs at now, Spwn's own ssh files written again from the records, and the path of
// Spwn's own configuration.
type Reaching struct {
	Pinned  func(ctx context.Context, name string) (string, error)
	Address func(ctx context.Context, name string) (string, error)
	Spell   func(ctx context.Context) error
	Config  string
}

// invariant: a machine is reached only when it is one of this Mac, runs, and has a host key pinned: a machine of
// another Mac (`mac/machine`) is refused by that Mac's name before anything is read, since its machines trust that
// Mac's key alone; a host whose machines Spwn did not make reaches none. Spwn's own ssh files are written again before
// the answer, so the configuration the owner's ssh reads holds the machine.
func (m Machines) Reach(ctx context.Context, raw string) (contract.Reached, error) {
	if mac, _, far := strings.Cut(raw, "/"); far {
		return contract.Reached{}, contract.Elsewhere.Of(mac)
	}
	machine, err := m.find(ctx, raw)
	if err != nil {
		return contract.Reached{}, err
	}
	r := m.Reaching
	if r == nil {
		return contract.Reached{}, contract.Released.Of(machine.Name)
	}
	if err := domain.Runs(machine); err != nil {
		return contract.Reached{}, err
	}
	fingerprint, err := r.Pinned(ctx, machine.Name)
	switch {
	case err != nil:
		return contract.Reached{}, contract.HostFailed.Because(machine.Name, err)
	case fingerprint == "":
		return contract.Reached{}, contract.Unpinned.Of(machine.Name)
	}
	if err := r.Spell(ctx); err != nil {
		return contract.Reached{}, contract.HostFailed.Because(machine.Name, err)
	}
	address, err := r.Address(ctx, machine.Name)
	if err != nil {
		return contract.Reached{}, contract.HostFailed.Because(machine.Name, err)
	}
	return contract.Reached{Machine: machine.Name, Address: address, Config: r.Config}, nil
}

func (m Machines) SSH(ctx context.Context, in contract.MachineInput) (contract.Reached, error) {
	return m.Reach(ctx, in.Machine)
}

// invariant: a command reaches no machine when it is empty or a word of it holds a NUL, which no shell carries.
func (m Machines) Exec(ctx context.Context, in contract.ExecInput) (contract.Reached, error) {
	if len(in.Command) == 0 || slices.ContainsFunc(in.Command, func(word string) bool { return strings.ContainsRune(word, 0) }) {
		return contract.Reached{}, contract.BadCommand.Of(in.Machine)
	}
	return m.Reach(ctx, in.Machine)
}
