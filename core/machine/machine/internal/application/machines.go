package application

import (
	"context"
	"errors"

	"spwn.sh/core/kernel/failure"

	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
)

type Machines struct {
	Host gateway.Host
	// invariant: the pages are handed in when the program is composed, and answered as they came: no page is known
	// here by name.
	Pages []contract.Page
}

func (m Machines) Read(ctx context.Context, in contract.NameInput) (contract.Detail, error) {
	machine, err := m.find(ctx, in.Name)
	if err != nil {
		return contract.Detail{}, err
	}
	return contract.Detail{Name: machine.Name, State: string(machine.State), Pages: append([]contract.Page{}, m.Pages...)}, nil
}

func (m Machines) Find(ctx context.Context, name string) error {
	_, err := m.find(ctx, name)
	return err
}

func (m Machines) Run(ctx context.Context, name string, command []string) (contract.Ran, error) {
	machine, err := m.find(ctx, name)
	if err != nil {
		return contract.Ran{}, err
	}
	if err := domain.Runs(machine); err != nil {
		return contract.Ran{}, err
	}
	output, exit, err := m.Host.Run(ctx, machine.Name, command)
	if err != nil {
		return contract.Ran{}, contract.HostFailed.Because(machine.Name, err)
	}
	return contract.Ran{Output: output, Exit: exit}, nil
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
		return contract.Machine{}, hosted(started.Name, err)
	}
	return contract.Machine{Name: started.Name, State: string(started.State)}, nil
}

// invariant: a machine that runs is stopped, its disk kept; one that does not run is left as it is, and says so.
func (m Machines) Stop(ctx context.Context, name string) (bool, error) {
	machine, err := m.find(ctx, name)
	if err != nil {
		return false, err
	}
	if machine.State != domain.Running {
		return false, nil
	}
	if err := m.Host.Stop(ctx, machine.Name); err != nil {
		return false, hosted(machine.Name, err)
	}
	return true, nil
}

func (m Machines) Delete(ctx context.Context, in contract.NameInput) (contract.Deleted, error) {
	machine, err := m.find(ctx, in.Name)
	if err != nil {
		return contract.Deleted{}, err
	}
	if err := m.Host.Delete(ctx, machine.Name); err != nil {
		return contract.Deleted{}, hosted(machine.Name, err)
	}
	return contract.Deleted{Name: machine.Name}, nil
}

// invariant: a host that refuses to act on a machine another program runs says so in its own words; any other
// failure of the host is the host's.
func hosted(name string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) && known.Mode.Code == contract.Released.Code {
		return known
	}
	return contract.HostFailed.Because(name, err)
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
