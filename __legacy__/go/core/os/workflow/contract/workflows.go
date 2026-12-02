package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

type ListInput struct{}

// value: a workflow of the project, as its file says it: the agent it starts, the machine that agent works on and
// the trigger it stands for; a file no command reaches is listed by its name alone, with why.
type Workflow struct {
	Name      string `json:"name"`
	Agent     string `json:"agent,omitempty"`
	Machine   string `json:"machine,omitempty"`
	Trigger   string `json:"trigger,omitempty"`
	Unreached string `json:"unreached,omitempty"`
}

// value: the workflows of the folder, and the project they are kept in; outside a project there is none, and they
// are your own Library's.
type Workflows struct {
	Workflows []Workflow `json:"workflows"`
	Project   string     `json:"project,omitempty"`
}

var List = call.Declaration[ListInput, Workflows]{
	Name:    "workflows.list",
	Summary: "List what this project runs without you: each workflow, its agent, its machine and its trigger, a clock or a watched folder.",
	Example: "workflows list",
	Errors:  []failure.Mode{Unsafe, FilesFailed},
	Far:     true,
}

type RunInput struct {
	Workflow string `json:"workflow" call:"argument" help:"the workflow, by its name"`
}

// value: one run of a workflow, asked by hand: the workflow, what fired it, the trigger it stands for, the agent it
// placed and the machine that agent works on, and the file the workflow is.
type Ran struct {
	Workflow string `json:"workflow"`
	Fired    string `json:"fired"`
	Trigger  string `json:"trigger"`
	Agent    string `json:"agent"`
	Machine  string `json:"machine"`
	File     string `json:"file"`
}

var Run = call.Declaration[RunInput, Ran]{
	Name:    "workflows.run",
	Summary: "Run a workflow once, now, as its trigger would: its agent is placed on its machine.",
	Example: "workflows run nightly-report",
	Errors:  []failure.Mode{BadName, NotFound, BadTrigger, NoAgent, NotPlaced, Unsafe, FilesFailed},
	Far:     true,
}

var (
	BadName = failure.Mode{
		Code:   "workflow.bad-name",
		Type:   failure.Refused,
		When:   "a workflow's name is lowercase letters, digits and dashes, starting with a letter, and no verb",
		Repair: "run `workflows list` to read the names",
	}
	NotFound = failure.Mode{
		Code:   "workflow.not-found",
		Type:   failure.NotFound,
		When:   "the project has no workflow of that name: no file `workflows/<name>.yaml` that says `kind: workflow`",
		Repair: "run `workflows list` to read the names",
	}
	BadTrigger = failure.Mode{
		Code:   "workflow.bad-trigger",
		Type:   failure.Refused,
		When:   "the workflow says no one trigger: a clock or a folder of the project it watches, never both, and a watched folder never climbs out of the project",
		Repair: "write `on: {clock: <cron>}` or `on: {watch: <folder of the project>}` in the workflow's file",
	}
	NoAgent = failure.Mode{
		Code:   "workflow.no-agent",
		Type:   failure.Refused,
		When:   "the workflow names no agent of the project",
		Repair: "run `agents list` to read the names, then write one as the workflow's `agent`",
	}
	NotPlaced = failure.Mode{
		Code:   "workflow.not-placed",
		Type:   failure.Refused,
		When:   "the workflow's agent could not be placed on its machine: the machine is not there, not running, or the fleet does not read",
		Repair: "run `machines list`, start the workflow's machine, then run the workflow again",
	}
	Unsafe = failure.Mode{
		Code:   "workflow.unsafe",
		Type:   failure.Refused,
		When:   "a file or a folder of the workflows is a link, a second name of a file, another user's, or open to others",
		Repair: "put a plain file of your own at that place, then run it again",
	}
	FilesFailed = failure.Mode{
		Code:   "workflow.files-failed",
		Type:   failure.Failed,
		When:   "the files of the project's workflows could not be read",
		Repair: "check the project's folder, then run it again",
	}
)
