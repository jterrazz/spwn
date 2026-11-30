package machine

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/infrastructure/replaced"
	"spwn.sh/core/machine/machine/internal/infrastructure/tart"
)

// value: the fleet as the engine holds it: the calls anyone asks, and the three things only the engine does for the
// parts it hosts, naming the machines that are there, finding one and running a command on it.
type Fleet struct {
	Calls    []call.Handler
	machines application.Machines
}

// value: hypervisor is the program that runs the machines, the `tart` of the PATH when empty; pages are what every
// part of the program shows on a machine.
func Compose(hypervisor string, pages []contract.Page) Fleet {
	return Over(tart.Host{Binary: hypervisor}, pages)
}

// value: the fleet of the machines the released Spwn runs on this Mac, read only, through the door runner with the
// owner's environment env: listed by the released command line, read inside by `ssh`, never started or deleted.
func Replaced(runner system.Runner, env []string, pages []contract.Page) Fleet {
	return Over(&replaced.Host{Runner: runner, Env: env}, pages)
}

func Over(host gateway.Host, pages []contract.Page) Fleet {
	machines := application.Machines{Host: host, Pages: pages}
	return Fleet{machines: machines, Calls: []call.Handler{
		call.Bind(contract.List, machines.List),
		call.Bind(contract.Read, machines.Read),
		call.Bind(contract.Start, machines.Start),
		call.Bind(contract.Delete, machines.Delete),
		call.BindWatch(contract.Watch, machines.Watch),
	}}
}

func (f Fleet) Find(ctx context.Context, name string) error {
	return f.machines.Find(ctx, name)
}

// value: the names of the machines that are there, in the order the host lists them.
func (f Fleet) Names(ctx context.Context) ([]string, error) {
	fleet, err := f.machines.List(ctx, contract.FleetInput{})
	if err != nil {
		return nil, err
	}
	names := make([]string, len(fleet.Machines))
	for i, listed := range fleet.Machines {
		names[i] = listed.Name
	}
	return names, nil
}

func (f Fleet) Run(ctx context.Context, name string, command []string) (contract.Ran, error) {
	return f.machines.Run(ctx, name, command)
}
