package application

import (
	"context"

	"spwn.sh/core/agent/agent/contract"
	"spwn.sh/core/agent/agent/internal/domain"
	"spwn.sh/core/kernel/call"
	machines "spwn.sh/core/machine/machine/contract"
)

type Agents struct {
	// value: the calls of the bricks this one needs; it asks `machines.list` and nothing else.
	Peers *call.Router
}

func (a Agents) Place(ctx context.Context, in contract.PlaceInput) (contract.Placement, error) {
	fleet, err := call.Ask(ctx, a.Peers, machines.List, machines.FleetInput{})
	if err != nil {
		return contract.Placement{}, contract.FleetFailed.Because(in.Machine, err)
	}
	for _, machine := range fleet.Machines {
		if machine.Name == in.Machine {
			return domain.Place(in.Agent, domain.Machine{Name: machine.Name, Running: machine.State == "running"})
		}
	}
	return contract.Placement{}, contract.NoMachine.Of(in.Machine)
}
