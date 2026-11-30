package contract

import "spwn.sh/core/extension"

// value: the jobs a machine's job manager holds for its user, as they were read: failing first, then Spwn's own, then
// the rest, each group by label.
type Automations struct {
	Machine     string       `json:"machine"`
	Automations []Automation `json:"automations"`
}

// value: one job: its label, its group, how it runs now, the process it runs, none when it waits, and the status its
// last run exited with.
type Automation struct {
	Label string `json:"label"`
	Group string `json:"group"`
	Run   string `json:"run"`
	PID   int    `json:"pid"`
	Exit  int    `json:"exit"`
}

// value: a job removed: its label, on its machine.
type Removed struct {
	Machine string `json:"machine"`
	Label   string `json:"label"`
}

// value: what the list takes: nothing it reads yet, its `--all` owed.
type ListInput struct{}

type RemoveInput struct {
	Label string `json:"label" call:"argument" help:"the label of the job, as automations list names it"`
}

var List = extension.Declaration[ListInput, Automations]{
	Name:    "automations.list",
	Summary: "List the jobs that run by themselves on a machine: failing first, then Spwn's own, then the rest.",
	Example: "automations list this-mac",
	Errors:  []extension.Mode{NoJobManager, Unreadable},
}

var Remove = extension.Declaration[RemoveInput, Removed]{
	Name:    "automations.remove",
	Summary: "Remove a job of the machine's user: stop it, then delete its file.",
	Example: "automations remove this-mac com.example.sync --yes",
	Errors:  []extension.Mode{NotYours, SpwnsOwn, NoJobManager, Unreadable, NotRemoved},
	Confirm: func(in RemoveInput) extension.Action {
		return extension.Action{Consequence: "the job " + in.Label + ", which stops and no longer starts by itself"}
	},
}

var (
	NoJobManager = extension.Mode{
		Code:   "automations.no-job-manager",
		Type:   extension.Refused,
		When:   "the machine has no `launchctl`: only a Mac's jobs are read yet",
		Repair: "list the automations of a Mac",
	}
	Unreadable = extension.Mode{
		Code:   "automations.unreadable",
		Type:   extension.Failed,
		When:   "the job manager did not say its jobs as a Mac's says them",
		Repair: "check that the machine is running, then run it again",
	}
	NotYours = extension.Mode{
		Code:   "automations.not-yours",
		Type:   extension.Refused,
		When:   "no job of that label runs for the machine's user: a job of the whole system is removed by its administrator, and Spwn never runs sudo for it",
		Repair: "read the label in `automations list`; for a job of the whole system, run it yourself in a terminal: `sudo launchctl bootout system/<label>`, then delete its file under /Library",
	}
	SpwnsOwn = extension.Mode{
		Code:   "automations.spwns-own",
		Type:   extension.Refused,
		When:   "the job is Spwn's own, which Spwn starts and ends itself",
		Repair: "quit Spwn to end it, or uninstall Spwn to remove it",
	}
	NotRemoved = extension.Mode{
		Code:   "automations.not-removed",
		Type:   extension.Failed,
		When:   "the job manager did not take the job out, or its file could not be deleted",
		Repair: "run it again; `automations list` says whether the job is still there",
	}
)
