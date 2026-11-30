package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: one thing a plan would do: the key that asked for it, the words a person approves, the command, and whether
// it is an admin step, which runs as root.
type Step struct {
	Key  string `json:"key"`
	Does string `json:"does"`
	Run  string `json:"run"`
	Root bool   `json:"root,omitempty"`
}

type Plan struct {
	Machine string `json:"machine"`
	File    string `json:"file"`
	Steps   []Step `json:"steps"`
}

type Done struct {
	Key    string `json:"key"`
	Does   string `json:"does"`
	Output string `json:"output"`
}

type Applied struct {
	Machine string `json:"machine"`
	File    string `json:"file"`
	Steps   []Done `json:"steps"`
}

type FileInput struct {
	File string `json:"file" call:"flag" help:"the file to read; Machinefile when absent"`
}

func (in FileInput) Named() string {
	if in.File == "" {
		return "Machinefile"
	}
	return in.File
}

// value: the history the core keeps of the file a machine follows, the last one alone: only that file is applied to
// it. `machinefile follow` writes it.
const Follows = "follows"

type Followed struct {
	File string `json:"file"`
}

var PlanOf = call.Declaration[FileInput, Plan]{
	Name:    "machinefile.plan",
	Summary: "Say what would bring a machine to what its file declares, and change nothing.",
	Example: "machinefile plan dev",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, KeyRefused},
	Far:     true,
}

var Apply = call.Declaration[FileInput, Applied]{
	Name:    "machinefile.apply",
	Summary: "Run the plan of a file on a machine, step by step, and stop at the first that fails.",
	Example: "machinefile apply dev --yes",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, KeyRefused, StepFailed, FollowsAnother, RootRefused, RootKept},
	Far:     true,
	Confirm: func(in FileInput) confirmation.Action {
		return confirmation.Action{Consequence: "the machine is changed as the plan of " + in.Named() + " lists"}
	},
}

var (
	NoFile = failure.Mode{
		Code:   "machinefile.no-file",
		Type:   failure.NotFound,
		When:   "the project holds no file of that name",
		Repair: "write the file, or name another with --file",
	}
	BadFile = failure.Mode{
		Code:   "machinefile.bad-file",
		Type:   failure.Refused,
		When:   "the file is not a document of keys",
		Repair: "write it as YAML, one top-level key per thing the machine should have",
	}
	Unreadable = failure.Mode{
		Code:   "machinefile.unreadable",
		Type:   failure.Refused,
		When:   "the folder of the project does not give the file",
		Repair: "name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`",
	}
	UnknownKey = failure.Mode{
		Code:   "machinefile.unknown-key",
		Type:   failure.Refused,
		When:   "nothing in this build owns that key, so the whole file is refused and nothing was planned",
		Repair: "run `extensions list` to read the keys this build holds, then remove the key or use a build that holds its owner",
	}
	KeyRefused = failure.Mode{
		Code:   "machinefile.key-refused",
		Type:   failure.Refused,
		When:   "the owner of the key did not accept what the file declares under it",
		Repair: "write under the key the document its owner reads",
	}
	StepFailed = failure.Mode{
		Code:   "machinefile.step-failed",
		Type:   failure.Failed,
		When:   "a step did not succeed on the machine; the steps after it were not run",
		Repair: "read what the step answered, repair it on the machine, then plan again",
	}
	RootRefused = failure.Mode{
		Code:   "machinefile.root-refused",
		Type:   failure.Refused,
		When:   "the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran",
		Repair: "read the reason, then apply again and give the rights when the plan asks for them, or remove the admin steps from the file",
	}
	RootKept = failure.Mode{
		Code:   "machinefile.root-kept",
		Type:   failure.Failed,
		When:   "every step ran, but the rights of an administrator given for the plan could not be given back at its end",
		Repair: "give them back yourself with `sudo -k` in a terminal on the machine",
	}
	FollowsAnother = failure.Mode{
		Code:   "machinefile.follows-another",
		Type:   failure.Refused,
		When:   "the machine follows another file, and only the file it follows is applied to it",
		Repair: "apply the file it follows, or make it follow this one first with `spwn machinefile follow <file>`",
	}
)
