package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

type Placement struct {
	Agent   string `json:"agent"`
	Machine string `json:"machine"`
}

type PlaceInput struct {
	Agent   string `json:"agent" call:"argument" help:"the agent"`
	Machine string `json:"machine" call:"argument" help:"the machine it will work on"`
}

var Place = call.Declaration[PlaceInput, Placement]{
	Name:    "agents.start",
	Summary: "Place an agent on a machine that is running.",
	Example: "agents start ada dev",
	Errors:  []failure.Mode{NoMachine, MachineStopped, FleetFailed},
	Far:     true,
	Acts:    true,
}

var (
	NoMachine = failure.Mode{
		Code:   "agent.no-machine",
		Type:   failure.NotFound,
		When:   "this host has no machine of that name",
		Repair: "run `machines list` to read the names",
	}
	MachineStopped = failure.Mode{
		Code:   "agent.machine-stopped",
		Type:   failure.Refused,
		When:   "the machine is not running, and an agent works only on a running machine",
		Repair: "start it with `machines start <machine>`, then place the agent again",
	}
	FleetFailed = failure.Mode{
		Code:   "agent.fleet-failed",
		Type:   failure.Failed,
		When:   "the fleet could not be read, so the machine could not be checked",
		Repair: "check that `machines list` answers, then run it again",
	}
)
