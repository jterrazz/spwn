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

// value: what would bring a machine to its file, and the digest that names this plan alone: an apply handed it runs
// only this plan.
type Plan struct {
	Machine string `json:"machine"`
	File    string `json:"file"`
	Steps   []Step `json:"steps"`
	Digest  string `json:"digest"`
}

type Done struct {
	Key    string `json:"key"`
	Does   string `json:"does"`
	Output string `json:"output"`
}

// value: what an apply ran, and the digest of the plan it ran, the one `machinefile plan` answered for the same file
// and the same machine.
type Applied struct {
	Machine string `json:"machine"`
	File    string `json:"file"`
	Steps   []Done `json:"steps"`
	Digest  string `json:"digest"`
}

// value: the file a call reads, when one is named; the one the machine follows when none is.
type FileInput struct {
	Machinefile string `json:"machinefile" call:"argument,optional" help:"a file of the project; the one the machine follows when left out"`
}

type ApplyInput struct {
	Machinefile string `json:"machinefile" call:"argument,optional" help:"a file of the project; the one the machine follows when left out"`
	// value: the digest of the plan a person read, which `machinefile plan` answers and an apply with none shows; nil
	// when no plan was read, and then nothing runs.
	Seen *string `json:"seen" call:"flag" help:"the digest of the plan you read; only that plan runs, and the apply is refused when the plan is no longer that one"`
}

type DiffInput struct {
	Machinefile string `json:"machinefile" call:"argument,optional" help:"a file of the project; the one the machine follows when left out"`
	Files       string `json:"files" call:"switch" help:"show each file an apply would write"`
}

type FollowInput struct {
	Machinefile string `json:"machinefile" call:"argument" help:"a file of the project, remembered by its path and never copied"`
}

type UnfollowInput struct{}

// value: the state of a key of the file on a machine, as its plan reads: present when it plans nothing, changed when
// it plans a step.
const (
	Present = "present"
	Changed = "changed"
)

// value: where a machine differs from its file under one key, and, asked with --files, each file the steps would
// write, or why a step cannot say them.
type Row struct {
	Key    string   `json:"key"`
	State  string   `json:"state"`
	Steps  []Step   `json:"steps,omitempty"`
	Writes []Writes `json:"writes,omitempty"`
}

type Writes struct {
	Does    string   `json:"does"`
	Files   []string `json:"files,omitempty"`
	Unknown string   `json:"unknown,omitempty"`
}

type Diff struct {
	Machine string `json:"machine"`
	File    string `json:"file"`
	Rows    []Row  `json:"rows"`
}

// value: the file a machine follows now, and the one it followed before; empty for none.
type Following struct {
	Machine string `json:"machine"`
	File    string `json:"file"`
	Was     string `json:"was"`
}

// value: the history the core keeps of the file a machine follows, the last one alone: only that file is applied to
// it. `machinefile follow` writes it, `machinefile unfollow` writes it empty.
const Follows = "follows"

type Followed struct {
	File string `json:"file"`
}

var PlanOf = call.Declaration[FileInput, Plan]{
	Name:    "machinefile.plan",
	Summary: "Say what would bring a machine to what its file declares, and change nothing.",
	Example: "machinefile plan --on dev",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, KeyRefused, FollowsNone},
	Far:     true,
}

var Apply = call.Declaration[ApplyInput, Applied]{
	Name:    "machinefile.apply",
	Summary: "Run the plan of a file on a machine, step by step, and stop at the first that fails.",
	Example: "machinefile apply --on dev --seen 6f5fd6b874e3a3ad --yes",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, KeyRefused, StepFailed, FollowsAnother, FollowsNone, Unseen, PlanChanged, RootRefused, RootKept},
	Far:     true,
	Confirm: func(in ApplyInput) confirmation.Action {
		if in.Seen == nil {
			return confirmation.Action{Consequence: "nothing yet: the plan of " + named(in.Machinefile) + " is shown first, with its digest, and only that plan runs, given back with --seen"}
		}
		return confirmation.Action{Consequence: "the machine is changed by the plan " + *in.Seen + " of " + named(in.Machinefile) + ", and by nothing else"}
	},
}

var DiffOf = call.Declaration[DiffInput, Diff]{
	Name:    "machinefile.diff",
	Summary: "Say where a machine differs from its file, one row per key, and never act.",
	Example: "machinefile diff --on dev --files",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, KeyRefused, FollowsNone},
	Far:     true,
}

var Follow = call.Declaration[FollowInput, Following]{
	Name:    "machinefile.follow",
	Summary: "Make a machine follow a file from now on, and apply nothing.",
	Example: "machinefile follow --on dev machines/dev.yaml",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey},
	Far:     true,
}

var Unfollow = call.Declaration[UnfollowInput, Following]{
	Name:    "machinefile.unfollow",
	Summary: "Make a machine follow no file, and remove nothing it holds.",
	Example: "machinefile unfollow --on dev --yes",
	Far:     true,
	Confirm: func(UnfollowInput) confirmation.Action {
		return confirmation.Action{Consequence: "the machine is no longer brought to what its file says; nothing installed is removed"}
	},
}

func named(file string) string {
	if file == "" {
		return "the file the machine follows"
	}
	return file
}

var (
	NoFile = failure.Mode{
		Code:   "machinefile.no-file",
		Type:   failure.NotFound,
		When:   "the project holds no file of that name",
		Repair: "write the file, or name another",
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
	FollowsNone = failure.Mode{
		Code:   "machinefile.follows-none",
		Type:   failure.Refused,
		When:   "no file was named, and the machine follows none",
		Repair: "make it follow one with `spwn machinefile follow <file>`, or name the file",
	}
	Unseen = failure.Mode{
		Code:   "machinefile.unseen",
		Type:   failure.NeedsConfirmation,
		When:   "nothing ran: the apply names no plan that was read, and here is the plan it would run, after its digest",
		Repair: "read the plan, then apply it with `--seen` and its digest: only that plan runs",
	}
	PlanChanged = failure.Mode{
		Code:   "machinefile.plan-changed",
		Type:   failure.Refused,
		When:   "the plan is no longer the one you read: the file or the machine changed since, so nothing ran",
		Repair: "read the plan again with `spwn machinefile plan`, then apply it with the digest it answers",
	}
)
