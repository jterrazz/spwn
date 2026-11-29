package domain

import "spwn.sh/spaces/agent/agents/contract"

// value: what this brick needs to know of a machine, and no more.
type Machine struct {
	Name    string
	Running bool
}

// invariant: an agent works only on a running machine.
func Place(agent string, machine Machine) (contract.Placement, error) {
	if !machine.Running {
		return contract.Placement{}, contract.MachineStopped.Of(machine.Name)
	}
	return contract.Placement{Agent: agent, Machine: machine.Name}, nil
}
