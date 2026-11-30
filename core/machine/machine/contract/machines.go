package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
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

// value: one page of a machine, as a face draws it: every field is an open string or number, given by whoever adds the page,
// and this contract names none of them. A page that says no code has a body of blocks; a face draws its icon beside
// it in the tree, and lists it at its order.
type Page struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Icon    string `json:"icon"`
	Order   int    `json:"order"`
	Pattern string `json:"pattern"`
	Call    string `json:"call"`
	Code    string `json:"code,omitempty"`
}

type Detail struct {
	Name  string `json:"name"`
	State string `json:"state"`
	Pages []Page `json:"pages"`
}

// value: what a command answered on a machine: not a call, since only the core runs one, for the part it hosts.
type Ran struct {
	Output string
	Exit   int
}

type FleetInput struct{}

type NameInput struct {
	Name string `json:"name" call:"argument" help:"the machine"`
}

var Read = call.Declaration[NameInput, Detail]{
	Name:    "machines.show",
	Summary: "Read one machine: its state, and every page this build shows for it.",
	Example: "machines show dev",
	Errors:  []failure.Mode{BadName, NoMachine, HostFailed},
	Far:     true,
}

var List = call.Declaration[FleetInput, Fleet]{
	Name:    "machines.list",
	Summary: "List the machines of this host, and the state of each.",
	Example: "machines list",
	Errors:  []failure.Mode{HostFailed},
	Far:     true,
}

var Start = call.Declaration[NameInput, Machine]{
	Name:    "machines.start",
	Summary: "Start a machine that is stopped.",
	Example: "machines start dev",
	Errors:  []failure.Mode{BadName, NoMachine, AlreadyRunning, Released, HostFailed},
	Far:     true,
}

var Delete = call.Declaration[NameInput, Deleted]{
	Name:    "machines.delete",
	Summary: "Delete a machine and its disk, for good.",
	Example: "machines delete dev --yes",
	Errors:  []failure.Mode{BadName, NoMachine, Released, HostFailed},
	Far:     true,
	Confirm: func(in NameInput) confirmation.Action {
		return confirmation.Action{Consequence: "the machine " + in.Name + ", its disk and everything on it"}
	},
}

var Watch = call.Declaration[FleetInput, Fleet]{
	Name:    "machines.watch",
	Summary: "Answer the fleet, then again each time a machine changes.",
	Example: "machines watch",
	Errors:  []failure.Mode{HostFailed},
	Far:     true,
}
