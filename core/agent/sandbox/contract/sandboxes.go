package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: a folder of the machine a sandbox shares with its agents: its name inside the sandbox, its path on the
// machine, and whether the agents only read it.
type Workspace struct {
	Name     string `json:"name"`
	Path     string `json:"path"`
	ReadOnly bool   `json:"readOnly"`
}

// value: a sandbox of the project, as its file says it; a file no command reaches is listed by its name alone, with
// why.
type Sandbox struct {
	Name      string   `json:"name"`
	Agents    []string `json:"agents,omitempty"`
	Runs      bool     `json:"runs"`
	File      string   `json:"file,omitempty"`
	Unreached string   `json:"unreached,omitempty"`
}

// value: the sandboxes of the folder on one machine, the project they are of, and the machine, empty for This Mac;
// outside a project there is none, and they are your own Library's.
type Sandboxes struct {
	Sandboxes []Sandbox `json:"sandboxes"`
	Project   string    `json:"project,omitempty"`
	Machine   string    `json:"machine,omitempty"`
}

// value: one sandbox whole: the machine it is on, empty for This Mac, its agents, the one that leads, the folders it
// shares, and whether it runs.
type Shown struct {
	Name       string      `json:"name"`
	Machine    string      `json:"machine,omitempty"`
	Agents     []string    `json:"agents"`
	Lead       string      `json:"lead,omitempty"`
	Workspaces []Workspace `json:"workspaces"`
	Runs       bool        `json:"runs"`
	File       string      `json:"file"`
}

// value: what happened in a sandbox, event by event, oldest first.
type Event struct {
	At   string `json:"at"`
	Says string `json:"says"`
}

type Logs struct {
	Events []Event `json:"events"`
}

type Entered struct {
	Name string `json:"name"`
}

type Deleted struct {
	Name string `json:"name"`
}

type ListInput struct {
	Machine string `json:"machine" call:"on" help:"the machine whose sandboxes are listed; This Mac, or the one spwn use chose, when it is left out"`
}

type SandboxInput struct {
	Machine string `json:"machine" call:"on" help:"the machine the sandbox is on; This Mac, or the one spwn use chose, when it is left out"`
	Sandbox string `json:"sandbox" call:"argument" help:"the sandbox"`
}

type CreateInput struct {
	Machine   string   `json:"machine" call:"on" help:"the machine the sandbox is made on; This Mac, or the one spwn use chose, when it is left out"`
	Name      string   `json:"name" call:"argument" help:"the new sandbox's name: lowercase letters, digits and dashes"`
	Agent     []string `json:"agent" call:"flag" help:"an agent to put in it, once per agent; the first one leads"`
	Workspace []string `json:"workspace" call:"flag" help:"a folder of the machine it shares, once per folder: path, name=path or name=path:ro"`
}

type LogsInput struct {
	Machine string `json:"machine" call:"on" help:"the machine the sandbox is on; This Mac, or the one spwn use chose, when it is left out"`
	Sandbox string `json:"sandbox" call:"argument" help:"the sandbox"`
	Lines   string `json:"lines" call:"flag" short:"n" help:"how many events from the end, 50 when not given; 0 is every event"`
	Follow  string `json:"follow" call:"switch" short:"f" help:"keep printing new events until Ctrl-C"`
}

type EditInput struct {
	Machine string `json:"machine" call:"on" help:"the machine the sandbox is on; This Mac, or the one spwn use chose, when it is left out"`
	Sandbox string `json:"sandbox" call:"argument" help:"the sandbox"`
	Name    string `json:"name" call:"flag" help:"its new name"`
}

var List = call.Declaration[ListInput, Sandboxes]{
	Name:    "sandboxes.list",
	Summary: "List the sandboxes of this project (or your own outside one) on a machine: the agents in each, and whether it runs.",
	Example: "sandboxes list --on build",
	Errors:  []failure.Mode{NoMachine, FleetFailed, Unsafe, FilesFailed},
	Far:     true,
}

var Show = call.Declaration[SandboxInput, Shown]{
	Name:    "sandboxes.show",
	Summary: "Show one sandbox: its agents and the one that leads, the folders it shares, whether it runs.",
	Example: "sandboxes show lab --on build",
	Errors:  []failure.Mode{BadName, NoMachine, FleetFailed, NotFound, Unsafe, FilesFailed},
	Far:     true,
}

var Create = call.Declaration[CreateInput, Shown]{
	Name:    "sandboxes.create",
	Summary: "Make a sandbox's file on a machine, with the agents it holds and the folders it shares, and print its path.",
	Example: "sandboxes create lab --agent neo --agent trinity --workspace data=/srv/data:ro --on build",
	Errors:  []failure.Mode{BadName, NoMachine, FleetFailed, Exists, NoAgent, BadWorkspace, Unsafe, FilesFailed},
	Far:     true,
	Here:    func(in CreateInput) bool { return in.Machine == "" && len(in.Workspace) > 0 },
}

var Enter = call.Declaration[SandboxInput, Entered]{
	Name:    "sandboxes.enter",
	Summary: "Open a terminal session inside a sandbox that runs.",
	Example: "sandboxes enter lab --on build",
	Errors:  []failure.Mode{BadName, NoMachine, FleetFailed, NotFound, NotRunning, Unsafe, FilesFailed},
	Far:     true,
	Acts:    true,
}

var LogsOf = call.Declaration[LogsInput, Logs]{
	Name:    "sandboxes.logs",
	Summary: "Print what happened in a sandbox that runs, event by event, oldest first, and the events next while it follows.",
	Example: "sandboxes logs lab --lines 20 --on build",
	Errors:  []failure.Mode{BadName, BadLines, NoMachine, FleetFailed, NotFound, NotRunning, Unsafe, FilesFailed},
	Far:     true,
}

var Edit = call.Declaration[EditInput, Shown]{
	Name:    "sandboxes.edit",
	Summary: "Rename a sandbox: its file is written under the new name, then the old one is removed.",
	Example: "sandboxes edit lab --name research --on build",
	Errors:  []failure.Mode{BadName, NoMachine, FleetFailed, NotFound, Exists, Unsafe, FilesFailed},
	Far:     true,
}

var Delete = call.Declaration[SandboxInput, Deleted]{
	Name:    "sandboxes.delete",
	Summary: "Delete a sandbox's file, for good, after its name is typed. The agents' memory stays: only the place goes.",
	Example: "sandboxes delete lab --confirm lab --on build",
	Errors:  []failure.Mode{BadName, NoMachine, FleetFailed, NotFound, Unsafe, FilesFailed},
	Far:     true,
	Names:   "sandbox",
	Confirm: func(in SandboxInput) confirmation.Action {
		return confirmation.Action{Consequence: "the sandbox " + in.Sandbox + " and its file"}
	},
}

var (
	BadName = failure.Mode{
		Code:   "sandbox.bad-name",
		Type:   failure.Refused,
		When:   "the name is not one a sandbox takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `sandboxes`",
		Repair: "name it like `lab` or `research`",
	}
	NotFound = failure.Mode{
		Code:   "sandbox.not-found",
		Type:   failure.NotFound,
		When:   "this project has no sandbox of that name on that machine: no file of its name that says `kind: sandbox` and the machine",
		Repair: "run `sandboxes list` with the same `--on` to read the names",
	}
	NoMachine = failure.Mode{
		Code:   "sandbox.no-machine",
		Type:   failure.NotFound,
		When:   "this host has no machine of that name",
		Repair: "run `machines list` to read the names",
	}
	FleetFailed = failure.Mode{
		Code:   "sandbox.fleet-failed",
		Type:   failure.Failed,
		When:   "the fleet could not be read, so the machine could not be checked",
		Repair: "check that `machines list` answers, then run it again",
	}
	Exists = failure.Mode{
		Code:   "sandbox.exists",
		Type:   failure.Refused,
		When:   "something of that name is already in the project's sandboxes, and it is left as it is",
		Repair: "pick another name, or delete that sandbox first",
	}
	NoAgent = failure.Mode{
		Code:   "sandbox.no-agent",
		Type:   failure.NotFound,
		When:   "an agent named for the sandbox is no agent of this project",
		Repair: "make it first with `agents create <name>`, or run `agents list` to read the names",
	}
	BadWorkspace = failure.Mode{
		Code:   "sandbox.bad-workspace",
		Type:   failure.Refused,
		When:   "a shared folder is not an absolute clean path, optionally named by name= and read only by :ro",
		Repair: "give each as /path, name=/path or name=/path:ro",
	}
	BadLines = failure.Mode{
		Code:   "sandbox.bad-lines",
		Type:   failure.Refused,
		When:   "the number of events is not a whole number from 0",
		Repair: "give --lines a whole number, 0 for every event",
	}
	NotRunning = failure.Mode{
		Code:   "sandbox.not-running",
		Type:   failure.Refused,
		When:   "the sandbox does not run: no agent was started in it",
		Repair: "start its agents in it with `agents start <agent> --sandbox <sandbox>`",
	}
	Unsafe = failure.Mode{
		Code:   "sandbox.unsafe",
		Type:   failure.Refused,
		When:   "a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it",
		Repair: "put the sandboxes folder back as a plain folder of yours, then run it again",
	}
	FilesFailed = failure.Mode{
		Code:   "sandbox.files-failed",
		Type:   failure.Failed,
		When:   "the files of the project could not be read or written",
		Repair: "run it again, and report the message above if it fails the same way",
	}
)
