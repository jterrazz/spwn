package contract

import (
	"spwn.sh/core/call"
	"spwn.sh/core/confirmation"
	"spwn.sh/core/failure"
)

type Machine struct {
	Name  string `json:"name"`
	State string `json:"state"`
}

type Fleet struct {
	Machines []Machine `json:"machines"`
}

type Deleted struct {
	Name string `json:"name"`
}

type FleetInput struct{}

type NameInput struct {
	Name string `json:"name" call:"argument" help:"the machine"`
}

var List = call.Declaration[FleetInput, Fleet]{
	Name:    "machines.list",
	Summary: "List the machines of this host, and the state of each.",
	Example: "machines list",
	Errors:  []failure.Mode{HostFailed},
}

var Start = call.Declaration[NameInput, Machine]{
	Name:    "machines.start",
	Summary: "Start a machine that is stopped.",
	Example: "machines start dev",
	Errors:  []failure.Mode{BadName, NoMachine, AlreadyRunning, HostFailed},
}

var Delete = call.Declaration[NameInput, Deleted]{
	Name:    "machines.delete",
	Summary: "Delete a machine and its disk, for good.",
	Example: "machines delete dev --yes",
	Errors:  []failure.Mode{BadName, NoMachine, HostFailed},
	Confirm: func(in NameInput) confirmation.Action {
		return confirmation.Action{Consequence: "the machine " + in.Name + ", its disk and everything on it"}
	},
}

var Watch = call.Declaration[FleetInput, Fleet]{
	Name:    "machines.watch",
	Summary: "Answer the fleet, then again each time a machine changes.",
	Example: "machines watch",
	Errors:  []failure.Mode{HostFailed},
}
