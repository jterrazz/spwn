package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

type SourcesInput struct{}

// value: a shared source this Mac follows: its name, its address, the folder of the repository its files are under,
// and the commit its copy stands at.
type Followed struct {
	Name   string `json:"name"`
	URL    string `json:"url"`
	Folder string `json:"folder"`
	Commit string `json:"commit"`
}

type Sources struct {
	Sources []Followed `json:"sources"`
}

type AddInput struct {
	Name   string `json:"name" call:"argument" help:"the name its files are then given, @<name>/..."`
	URL    string `json:"url" call:"argument" help:"its git address, over https or ssh"`
	Folder string `json:"folder" call:"flag" help:"the folder of the repository the Library is under; its root when absent"`
}

type RemoveInput struct {
	Name string `json:"name" call:"argument" help:"the shared source's name"`
}

// value: a source no longer followed, and the files of yours that still name one of its files; nothing is deleted.
type Removed struct {
	Name    string   `json:"name"`
	Pointed []string `json:"pointed"`
}

type UpdateInput struct {
	Name string `json:"name" call:"argument,optional" help:"one shared source; every one when absent"`
}

// value: what a source moved by, file by file, from the commit its copy stood at to the one it stands at now.
type Moved struct {
	Name    string   `json:"name"`
	From    string   `json:"from"`
	To      string   `json:"to"`
	Changed []string `json:"changed"`
}

type Updated struct {
	Sources []Moved `json:"sources"`
}

var (
	SourcesOf = call.Declaration[SourcesInput, Sources]{
		Name:    "sources.list",
		Summary: "List the shared sources this Mac follows: name, address, folder, and the commit its copy stands at.",
		Example: "sources list",
		Errors:  []failure.Mode{Unkept},
	}
	Add = call.Declaration[AddInput, Followed]{
		Name:    "sources.add",
		Summary: "Follow a shared repository under a name; its files are then @<name>/... The address is checked first.",
		Example: "sources add studio git@github.com:jterrazz/studio-fleet.git",
		Errors:  []failure.Mode{BadName, Reserved, BadAddress, SignedAddress, Taken, Unreachable, Invalid, Unkept},
	}
	Remove = call.Declaration[RemoveInput, Removed]{
		Name:    "sources.remove",
		Summary: "Stop following a shared source; nothing is deleted, and every file of yours that names it is said.",
		Example: "sources remove studio --yes",
		Errors:  []failure.Mode{NotFollowed, Unkept},
		Confirm: func(in RemoveInput) confirmation.Action {
			return confirmation.Action{Consequence: "the files the source " + in.Name + " alone gives"}
		},
	}
	Update = call.Declaration[UpdateInput, Updated]{
		Name:    "sources.update",
		Summary: "Take what changed in a shared source since your copy, and say it file by file; no machine is touched.",
		Example: "sources update studio",
		Errors:  []failure.Mode{NotFollowed, Unreachable, Unkept},
	}
)
