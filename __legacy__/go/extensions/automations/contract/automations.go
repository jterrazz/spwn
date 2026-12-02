package contract

import "spwn.sh/core/extension"

// value: the jobs a machine's job manager holds for its user, as they were read: failing first, then the orphans,
// whose program is gone, then Spwn's own, then the ones of an app Spwn knows, then the rest, each group by label.
// Without `--all`, only the failing and the orphans are said whole: every other group is folded to its count.
type Automations struct {
	Machine     string       `json:"machine"`
	Automations []Automation `json:"automations"`
	Folded      []Folded     `json:"folded"`
}

// value: one job: its label, its group, the app it belongs to when Spwn knows it, how it runs now, the process it
// runs, none when it waits, and the status its last run exited with.
type Automation struct {
	Label string `json:"label"`
	Group string `json:"group"`
	App   string `json:"app"`
	Run   string `json:"run"`
	PID   int    `json:"pid"`
	Exit  int    `json:"exit"`
}

// value: a group the list does not unfold, and how many jobs it holds.
type Folded struct {
	Group string `json:"group"`
	Jobs  int    `json:"jobs"`
}

// value: a job removed: its label, on its machine.
type Removed struct {
	Machine string `json:"machine"`
	Label   string `json:"label"`
}

type ListInput struct {
	All string `json:"all" call:"switch" help:"unfold every group"`
}

type RemoveInput struct {
	Label string `json:"label" call:"argument" help:"the label of the job, as automations list names it"`
}

var List = extension.Declaration[ListInput, Automations]{
	Name:    "automations.list",
	Summary: "List the jobs that run by themselves on a machine: failing first, then orphans, then Spwn's own, known apps', unknown.",
	Example: "automations list this-mac --all",
	Errors:  []extension.Mode{NoJobManager, Unreadable},
}

var Remove = extension.Declaration[RemoveInput, Removed]{
	Name:    "automations.remove",
	Summary: "Remove a job of the machine's user: stop it, then delete its file.",
	Example: "automations remove this-mac com.example.sync --confirm com.example.sync",
	Errors:  []extension.Mode{NotYours, SpwnsOwn, Released, Outside, NoJobManager, Unreadable, NotRemoved},
	Names:   "label",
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
	Released = extension.Mode{
		Code:   "automations.released",
		Type:   extension.Refused,
		When:   "the job is still run by the released Spwn",
		Repair: "end or remove it from the released Spwn, which runs it until Spwn Next replaces it on this Mac",
	}
	Outside = extension.Mode{
		Code:   "automations.outside",
		Type:   extension.Refused,
		When:   "the job's file is no plain file of one name right in the user's `~/Library/LaunchAgents`: a job of every user, from `/Library/LaunchAgents`, a file that is a link or in a linked folder, or no file at all; nothing was stopped or deleted",
		Repair: "for a job of every user, run it yourself in a terminal: `sudo launchctl bootout gui/$(id -u)/<label>`, then `sudo rm /Library/LaunchAgents/<label>.plist`; a link, or a file that is not there, is yours to look at; on a guest, the job lives outside the user's folder, and its admin removes it on that machine, never by `sudo rm` from here",
	}
	NotRemoved = extension.Mode{
		Code:   "automations.not-removed",
		Type:   extension.Failed,
		When:   "the job manager did not take the job out, or its file could not be deleted",
		Repair: "run it again; `automations list` says whether the job is still there",
	}
)
