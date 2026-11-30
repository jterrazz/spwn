package application

import (
	"context"
	"errors"
	"slices"

	"spwn.sh/core/extension"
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
	name, err := domain.Named(in.Name)
	if err != nil {
		return contract.Machine{}, err
	}
	fleet, err := m.Host.Machines(ctx)
	if err != nil {
		return contract.Machine{}, contract.HostFailed.Because(name, err)
	}
	machine, err := domain.Find(fleet, name)
	if err != nil {
		return contract.Machine{}, err
	}
	started, err := domain.Start(machine)
	if err != nil {
		return contract.Machine{}, err
	}
	if err := domain.Room(fleet, machine); err != nil {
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

// value: the call `machines.stop`: the machine stopped, or left as it is when it does not run.
func (m Machines) Halt(ctx context.Context, in contract.MachineInput) (contract.Machine, error) {
	machine, err := m.find(ctx, in.Machine)
	if err != nil {
		return contract.Machine{}, err
	}
	if _, err := m.Stop(ctx, machine.Name); err != nil {
		return contract.Machine{}, err
	}
	return contract.Machine{Name: machine.Name, State: string(domain.Stopped)}, nil
}

func (m Machines) Create(ctx context.Context, in contract.CreateInput) (contract.Machine, error) {
	name, err := domain.Named(in.Name)
	if err != nil {
		return contract.Machine{}, err
	}
	if name == extension.ThisMac {
		return contract.Machine{}, contract.BadName.Of(name)
	}
	if err := m.Host.Create(ctx, name, in.Image); err != nil {
		return contract.Machine{}, hosted(name, err)
	}
	return contract.Machine{Name: name, State: string(domain.Stopped)}, nil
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

// value: the refusals a host says in the words of this brick, which are answered as they are.
var said = []failure.Mode{contract.Released, contract.Taken, contract.NoImage, contract.NoMachine, contract.Running}

// invariant: a host that refuses to act on a machine another program runs, or refuses in the words of this brick,
// says so in its own words; any other failure of the host is the host's.
func hosted(name string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) && slices.ContainsFunc(said, func(mode failure.Mode) bool { return mode.Code == known.Mode.Code }) {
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
