package contract

import (
	"encoding/json"
	"regexp"
	"strings"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

var bare = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}$`)

// invariant: a word names a file of the Library when it says its source, `@<source>/<name>`, or is a bare name, small
// letters, digits and dashes with no dot and no slash, the owner's own; any other word is a path of the project, so
// `./dev` names the project's file where `dev` names his Library's. A path of the project is a path of the Mac that
// answers, refused to a paired Mac; a Library name is not.
func LibraryName(word string) bool {
	return strings.HasPrefix(word, "@") || bare.MatchString(word)
}

// value: whether a call that reads a file of the project by the word given names a path of the Mac that answers: any
// word given does, since these calls read the project alone; none given is the file the machine follows.
func projectPath(file string) bool { return file != "" }

// value: one thing a plan would do: the key that asked for it, the words a person approves, the command, and whether
// it is an admin step, which runs as root.
type Step struct {
	Key  string `json:"key"`
	Does string `json:"does"`
	Run  string `json:"run"`
	Root bool   `json:"root,omitempty"`
	// value: the step takes back what Spwn installed under its key that the file no longer lists.
	Removes bool `json:"removes,omitempty"`
}

// value: what would bring a machine to its file, and the digest that names this plan alone: an apply handed it runs
// only this plan.
type Plan struct {
	Machine string `json:"machine"`
	File    string `json:"file"`
	Steps   []Step `json:"steps"`
	Digest  string `json:"digest"`
}

// value: what a chain of files gives one key, and the file that gives it: the one named, or one it extends.
type Given struct {
	Document json.RawMessage `json:"document"`
	File     string          `json:"file"`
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
	Phase       string `json:"phase" call:"flag" help:"the part of the machine's life planned: image, boot or apply; apply when left out"`
}

type ApplyInput struct {
	Machinefile string `json:"machinefile" call:"argument,optional" help:"a file of the project; the one the machine follows when left out"`
	Phase       string `json:"phase" call:"flag" help:"the part of the machine's life carried out: image, boot or apply; apply when left out"`
	Remove      string `json:"remove" call:"switch" help:"also take back what Spwn installed for the file that it lists no longer; asks the machine's name"`
	// value: the digest of the plan a person read, which `machinefile plan` answers and an apply with none shows; nil
	// when no plan was read, and then nothing runs.
	Seen *string `json:"seen" call:"flag" help:"the digest of the plan you read; only that plan runs, and the apply is refused when the plan is no longer that one"`
}

type UpdateInput struct {
	Machinefile string `json:"machinefile" call:"argument,optional" help:"a file of the project; the one the machine follows when left out"`
	// value: the digest of the update a person read, which an update with none shows; nil when none was read, and then
	// nothing runs.
	Seen *string `json:"seen" call:"flag" help:"the digest of the update you read; only those steps run, and the update is refused when they are no longer those"`
}

type DiffInput struct {
	Machinefile string `json:"machinefile" call:"argument,optional" help:"a file of the project; the one the machine follows when left out"`
	Files       string `json:"files" call:"switch" help:"show each file an apply would write"`
}

type FollowInput struct {
	Machinefile string `json:"machinefile" call:"argument" help:"a file of the project, remembered by its path and never copied"`
	// value: the hour of the nightly update, HH:MM; nil leaves the hour the machine had.
	Nightly   *string `json:"nightly" call:"flag" help:"update the machine from its file every night at that time, HH:MM, while the engine runs"`
	NoNightly string  `json:"no-nightly" call:"switch" help:"stop the nightly update"`
}

type UnfollowInput struct{}

type ListInput struct{}

// value: where a Machinefile is read from: the folder of the project, the one source this brick reads a file from.
const Project = "project"

// value: a Machinefile a machine reads: its path, its source, the hour of its nightly update, and whether the machine
// matches it, its plan holding no step; a file whose plan is refused does not match, and says why.
type Listed struct {
	File    string `json:"file"`
	Source  string `json:"source"`
	Nightly string `json:"nightly,omitempty"`
	Matches bool   `json:"matches"`
	Refused string `json:"refused,omitempty"`
}

type Listing struct {
	Machine string   `json:"machine"`
	Files   []Listed `json:"files"`
}

type ExplainInput struct {
	Key  string `json:"key" call:"argument,optional" help:"one key of the file, or a path below it (plugins.git); every key when left out"`
	File string `json:"file" call:"flag" help:"a file of the project to explain; the one the machine follows when left out"`
}

// value: one value a file ends up with, and the file it comes from: the one named, or one it extends.
type Value struct {
	Key   string          `json:"key"`
	Value json.RawMessage `json:"value"`
	From  string          `json:"from"`
}

type Explained struct {
	Machine string  `json:"machine"`
	File    string  `json:"file"`
	Values  []Value `json:"values"`
}

type ValidateInput struct {
	Machinefiles string `json:"machinefile" call:"words" help:"the files of the project to read, by their paths, separated by spaces"`
}

// value: one thing a file says that Spwn refuses: where, the key or the whole file when empty; what is wrong; and what
// to write instead.
type Refusal struct {
	Place string `json:"place"`
	Says  string `json:"says"`
	Write string `json:"write"`
}

type Validated struct {
	File    string    `json:"file"`
	Refused []Refusal `json:"refused"`
}

// value: every file read with no machine in mind; valid when none of them holds a refusal.
type Validation struct {
	Valid bool        `json:"valid"`
	Files []Validated `json:"files"`
}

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

// value: the file a machine follows now, and the one it followed before; empty for none. Nightly is the hour of its
// nightly update, empty for none.
type Following struct {
	Machine string `json:"machine"`
	File    string `json:"file"`
	Was     string `json:"was"`
	Nightly string `json:"nightly,omitempty"`
}

// value: the history the core keeps of the file a machine follows, the last one alone: only that file is applied to
// it. `machinefile follow` writes it, `machinefile unfollow` writes it empty.
const Follows = "follows"

type Followed struct {
	File    string `json:"file"`
	Nightly string `json:"nightly,omitempty"`
}

// value: the history of the nightly update, the last night it took: the hour it was set to then, and the night, the
// time that hour last came. The job `nightly` writes it at each night it takes, before it runs.
const Nights = "nights"

type Night struct {
	Hour string `json:"hour"`
	At   string `json:"at"`
}

// value: the record that bounds a removal: for one file, the document under each key whose steps last all ran on the
// machine. An apply writes it; nothing else does, so it starts empty and what another program installed is never in it.
const Applies = "applied"

type Record struct {
	File string                     `json:"file"`
	Keys map[string]json.RawMessage `json:"keys"`
}

var PlanOf = call.Declaration[FileInput, Plan]{
	Name:    "machinefile.plan",
	Summary: "Say what would bring a machine to what its file declares, and change nothing.",
	Example: "machinefile plan --on dev",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, KeyRefused, FollowsNone, BadPhase, WaitsOnItself, BadExtends},
	Far:     true,
	Here:    func(in FileInput) bool { return projectPath(in.Machinefile) },
}

var Apply = call.Declaration[ApplyInput, Applied]{
	Name:    "machinefile.apply",
	Summary: "Run the plan of a file on a machine, step by step: a step that fails stops the steps of its key, and the other keys go on.",
	Example: "machinefile apply --on dev --seen 6f5fd6b874e3a3ad --yes",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, KeyRefused, StepFailed, FollowsAnother, FollowsNone, Unseen, PlanChanged, RootRefused, RootKept, BadPhase, WaitsOnItself, BadExtends},
	Far:     true,
	Confirm: func(in ApplyInput) confirmation.Action {
		removes := ""
		if in.Remove == "true" {
			removes = ", what Spwn installed for it that it no longer lists taken back"
		}
		if in.Seen == nil {
			if removes != "" {
				removes += ","
			}
			return confirmation.Action{Consequence: "nothing yet: the plan of " + named(in.Machinefile) + removes + " is shown first, with its digest, and only that plan runs, given back with --seen"}
		}
		return confirmation.Action{Consequence: "the machine is changed by the plan " + *in.Seen + " of " + named(in.Machinefile) + removes + ", and by nothing else"}
	},
	Erases: "remove",
	Here:   func(in ApplyInput) bool { return projectPath(in.Machinefile) },
}

var Update = call.Declaration[UpdateInput, Applied]{
	Name:    "machinefile.update",
	Summary: "Move every item a file lists as far as the file allows, and say what moved; the file itself is never written.",
	Example: "machinefile update --on dev --seen 6f5fd6b874e3a3ad --yes",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, KeyRefused, StepFailed, FollowsAnother, FollowsNone, Unseen, PlanChanged, RootRefused, RootKept, WaitsOnItself, BadExtends},
	Far:     true,
	Confirm: func(in UpdateInput) confirmation.Action {
		if in.Seen == nil {
			return confirmation.Action{Consequence: "nothing yet: the update of " + named(in.Machinefile) + " is shown first, with its digest, and only those steps run, given back with --seen"}
		}
		return confirmation.Action{Consequence: "the machine is changed by the update " + *in.Seen + " of " + named(in.Machinefile) + ", and by nothing else; the file is not written"}
	},
	Here: func(in UpdateInput) bool { return projectPath(in.Machinefile) },
}

var DiffOf = call.Declaration[DiffInput, Diff]{
	Name:    "machinefile.diff",
	Summary: "Say where a machine differs from its file, one row per key, and never act.",
	Example: "machinefile diff --on dev --files",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, KeyRefused, FollowsNone, WaitsOnItself, BadExtends},
	Far:     true,
	Here:    func(in DiffInput) bool { return projectPath(in.Machinefile) },
}

var Follow = call.Declaration[FollowInput, Following]{
	Name:    "machinefile.follow",
	Summary: "Make a machine follow a file from now on, and apply nothing.",
	Example: "machinefile follow --on dev machines/dev.yaml --nightly 03:00",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, UnknownKey, BadNightly, NightlyReleased, BadExtends},
	Far:     true,
	Here:    func(in FollowInput) bool { return projectPath(in.Machinefile) },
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

var List = call.Declaration[ListInput, Listing]{
	Name:    "machinefile.list",
	Summary: "List the Machinefile a machine follows, by its source, and whether the machine matches it; change nothing.",
	Example: "machinefile list --on dev",
	Far:     true,
}

var Explain = call.Declaration[ExplainInput, Explained]{
	Name:    "machinefile.explain",
	Summary: "Say each value a Machinefile ends up with, and the file it comes from, and change nothing.",
	Example: "machinefile explain greeting --on dev",
	Errors:  []failure.Mode{NoFile, BadFile, Unreadable, FollowsNone, BadExtends, NoKey},
}

var Validate = call.Declaration[ValidateInput, Validation]{
	Name:    "machinefile.validate",
	Summary: "Read files with no machine in mind, and say every key Spwn refuses in them, with what to write instead.",
	Example: "machinefile validate machines/laptop.yaml",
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
		When:   "a step did not succeed on the machine; the steps of its key after it, and of every key that waits on it, were not run, and every other key's steps were",
		Repair: "read what the step answered, repair it on the machine, then plan again: the plan holds only what is left",
	}
	BadExtends = failure.Mode{
		Code:   "machinefile.bad-extends",
		Type:   failure.Refused,
		When:   "the files the Machinefile extends do not make one chain: a loop, a line deeper than 8 files or a chain of more than 32, or two files neither of which extends the other giving one key differently",
		Repair: "read the files named, then break the loop, shorten the chain, or say the key in the file that extends both",
	}
	NoKey = failure.Mode{
		Code:   "machinefile.no-key",
		Type:   failure.NotFound,
		When:   "the file, and the files it extends, declare nothing under that key",
		Repair: "run `spwn machinefile explain` with no key to read every key the file declares",
	}
	WaitsOnItself = failure.Mode{
		Code:   "machinefile.waits-on-itself",
		Type:   failure.Failed,
		When:   "keys of the file wait on each other in a loop, so none of them can be planned first, and nothing was planned",
		Repair: "this build gives keys that wait on each other: report it, and leave one of the keys of the loop out of the file meanwhile",
	}
	BadPhase = failure.Mode{
		Code:   "machinefile.bad-phase",
		Type:   failure.Refused,
		When:   "the phase named is no part of a machine's life",
		Repair: "name image, boot or apply, or leave --phase out for apply",
	}
	BadNightly = failure.Mode{
		Code:   "machinefile.bad-nightly",
		Type:   failure.Refused,
		When:   "the hour of the nightly update is no time of day as HH:MM, or --nightly and --no-nightly were both given",
		Repair: "give --nightly an hour as 03:00, or --no-nightly alone to stop it",
	}
	NightlyReleased = failure.Mode{
		Code:   "machinefile.nightly-released",
		Type:   failure.Refused,
		When:   "the machine is still run by the released Spwn, so no nightly update is set on it before the swap",
		Repair: "follow the file without --nightly, or set the hour from the released Spwn",
	}
	NightRefused = failure.Mode{
		Code:   "machinefile.night-refused",
		Type:   failure.Refused,
		When:   "the plan of the night has admin steps, and nobody is there at night to give the rights, so none of its steps ran",
		Repair: "apply the file yourself with `spwn machinefile apply`, which asks for the rights",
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
