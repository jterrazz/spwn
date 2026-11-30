package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

type ListInput struct {
	Source string `json:"source" call:"flag" help:"one source only: yours, spwn or a shared source's name"`
	Kind   string `json:"kind" call:"flag" help:"one kind only: image, plugin, pack, template, machinefile, agent, team, skill, workflow, project"`
}

// value: one file of the Library as a tree lists it: its name, which says its source, and its one sentence.
type File struct {
	Name    string `json:"name"`
	Summary string `json:"summary"`
}

type Kind struct {
	Kind  string `json:"kind"`
	Files []File `json:"files"`
}

type Source struct {
	Source string `json:"source"`
	Kinds  []Kind `json:"kinds"`
}

// value: the Library as a tree: each source, each kind, each file; yours first, then what ships, then each shared
// source by its name.
type Tree struct {
	Sources []Source `json:"sources"`
}

type ShowInput struct {
	Name string `json:"name" call:"argument" help:"a Library name: bare for yours, @spwn/<name>, @<source>/<name>"`
}

// value: one file: where it comes from, what it names, which files of the Library name it, and its text as written.
type Shown struct {
	Name    string   `json:"name"`
	Source  string   `json:"source"`
	Kind    string   `json:"kind"`
	Path    string   `json:"path"`
	Summary string   `json:"summary"`
	Names   []string `json:"names"`
	UsedBy  []string `json:"usedBy"`
	Text    string   `json:"text"`
}

type NewInput struct {
	Kind string `json:"kind" call:"argument" help:"the kind of the file"`
	Name string `json:"name" call:"argument" help:"a bare name: the file is yours"`
}

type CopyInput struct {
	Name    string `json:"name" call:"argument" help:"the file to copy: @spwn/<name> or @<source>/<name>"`
	NewName string `json:"new-name" call:"argument,optional" help:"the bare name of your copy; the same name when absent"`
}

// value: a file of yours the Library wrote, and where; nothing points at it until you write its name.
type Made struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

type EditInput struct {
	Name string `json:"name" call:"argument" help:"a bare name of yours"`
}

type ValidateInput struct {
	Name string `json:"name" call:"argument,optional" help:"a Library name or a source's folder; every file of yours when absent"`
}

// value: what a check read: how many files, each one judged whole.
type Validated struct {
	Checked int `json:"checked"`
}

var (
	List = call.Declaration[ListInput, Tree]{
		Name:    "library.list",
		Summary: "List the Library as a tree: each source, each kind, each file, with what it is.",
		Example: "library list --source spwn --kind pack",
		Errors:  []failure.Mode{BadKind, NoSource, Unreadable},
	}
	Show = call.Declaration[ShowInput, Shown]{
		Name:    "library.show",
		Summary: "Show one file: what it names, which files name it, where it lives, and its text.",
		Example: "library show @spwn/agent-ready",
		Errors:  []failure.Mode{BadName, NoFile, NoSource, Unreadable},
	}
	New = call.Declaration[NewInput, Made]{
		Name:    "library.new",
		Summary: "Create a file of yours from the kind's starting text, and print its path; it never replaces a file.",
		Example: "library new pack web-tools",
		Errors:  []failure.Mode{BadKind, BadName, Exists, Unreadable},
	}
	Copy = call.Declaration[CopyInput, Made]{
		Name:    "library.copy",
		Summary: "Copy a file that ships or that a shared source gives to yours, so you can change it.",
		Example: "library copy @spwn/agent-ready my-agent-ready",
		Errors:  []failure.Mode{BadName, NoFile, NoSource, Exists, Unreadable},
	}
	Edit = call.Declaration[EditInput, Made]{
		Name:    "library.edit",
		Summary: "Answer the path of a file of yours, which your editor opens; one that is not yours is refused.",
		Example: "library edit web-tools",
		Errors:  []failure.Mode{BadName, NotYours, NoFile},
	}
	Validate = call.Declaration[ValidateInput, Validated]{
		Name:    "library.validate",
		Summary: "Check files or a source's folder: the layout, every key the Library reads, every name they give.",
		Example: "library validate ./my-source",
		Errors:  []failure.Mode{BadName, NoFile, NoSource, Invalid, Unreadable},
	}
)
