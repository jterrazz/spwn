package machine

import (
	"context"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/infrastructure/tart"
)

// value: the fleet as the engine holds it: the calls anyone asks, and the four things only the engine does for the
// parts it hosts and itself, naming the machines that are there, finding one, running a command on it and stopping it.
type Fleet struct {
	Calls    []call.Handler
	machines application.Machines
}

// value: the program that runs the machines, the `tart` of the PATH when empty; the folder that holds this engine's
// own machines, the only one the program is handed, with none of which no program is run; and the one environment it
// runs in.
type Hypervisor struct {
	Program, Home string
	Environment   []string
}

// value: pages are what every part of the program shows on a machine.
func Compose(hypervisor Hypervisor, pages []contract.Page) Fleet {
	return Over(tart.Host{Binary: hypervisor.Program, Home: hypervisor.Home, Environment: hypervisor.Environment}, pages)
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

// value: whether the machine ran and is stopped now, its disk kept; one that does not run is left as it is.
func (f Fleet) Stop(ctx context.Context, name string) (bool, error) {
	return f.machines.Stop(ctx, name)
}
