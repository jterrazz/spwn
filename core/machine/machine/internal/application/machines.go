package application

import (
	"context"

	"spwn.sh/spaces/machine/machines/contract"
	"spwn.sh/spaces/machine/machines/internal/application/ports"
	"spwn.sh/spaces/machine/machines/internal/domain"
)

type Machines struct {
	Host ports.Host
}

func (m Machines) List(ctx context.Context, _ contract.FleetInput) (contract.Fleet, error) {
	fleet, err := m.Host.Machines(ctx)
	if err != nil {
		return contract.Fleet{}, contract.HostFailed.Because("", err)
	}
	document := contract.Fleet{Machines: make([]contract.Machine, len(fleet))}
	for i, machine := range fleet {
		document.Machines[i] = contract.Machine{Name: machine.Name, State: string(machine.State)}
	}
	return document, nil
}

func (m Machines) Start(ctx context.Context, in contract.NameInput) (contract.Machine, error) {
	machine, err := m.find(ctx, in.Name)
	if err != nil {
		return contract.Machine{}, err
	}
	started, err := domain.Start(machine)
	if err != nil {
		return contract.Machine{}, err
	}
	if err := m.Host.Start(ctx, started.Name); err != nil {
		return contract.Machine{}, contract.HostFailed.Because(started.Name, err)
	}
	return contract.Machine{Name: started.Name, State: string(started.State)}, nil
}

func (m Machines) Delete(ctx context.Context, in contract.NameInput) (contract.Deleted, error) {
	machine, err := m.find(ctx, in.Name)
	if err != nil {
		return contract.Deleted{}, err
	}
	if err := m.Host.Delete(ctx, machine.Name); err != nil {
		return contract.Deleted{}, contract.HostFailed.Because(machine.Name, err)
	}
	return contract.Deleted{Name: machine.Name}, nil
}

// invariant: a watch answers the fleet at once, then the whole fleet again at each change, and stops at the first
// failure.
func (m Machines) Watch(ctx context.Context, in contract.FleetInput, each func(contract.Fleet)) error {
	var failed error
	answer := func() {
		if failed != nil {
			return
		}
		fleet, err := m.List(ctx, in)
		if failed = err; err == nil {
			each(fleet)
		}
	}
	answer()
	if failed != nil {
		return failed
	}
	if err := m.Host.Watch(ctx, answer); err != nil {
		return contract.HostFailed.Because("", err)
	}
	return failed
}

func (m Machines) find(ctx context.Context, raw string) (domain.Machine, error) {
	name, err := domain.Named(raw)
	if err != nil {
		return domain.Machine{}, err
	}
	fleet, err := m.Host.Machines(ctx)
	if err != nil {
		return domain.Machine{}, contract.HostFailed.Because(name, err)
	}
	return domain.Find(fleet, name)
}
