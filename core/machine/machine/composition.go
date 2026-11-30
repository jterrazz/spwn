package machine

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/infrastructure/replaced"
)

// value: the fleet as the engine holds it: the calls anyone asks, and the three things only the engine does for the
// parts it hosts, naming the machines that are there, finding one and running a command on it.
type Fleet struct {
	Calls    []call.Handler
	machines application.Machines
}

// value: on a Mac, this Mac, then the fleet of the machines the released Spwn runs on it, read only, through the door
// runner with the owner's environment, read by name from variable: this Mac read by the door itself, the machines
// listed by the released command line and read inside by `ssh`, never started or deleted, and offered no stop; pages
// are what every part of the program shows on a machine.
func Replaced(runner system.Runner, variable func(name string) (string, bool), pages []contract.Page) Fleet {
	host := &replaced.Host{Runner: runner, Env: replaced.Owner(variable)}
	if replaced.OnAMac {
		return Over(replaced.Local{Host: host}, pages)
	}
	return Over(host, pages)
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
