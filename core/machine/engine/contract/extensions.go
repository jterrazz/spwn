package contract

import "spwn.sh/core/kernel/call"

type Tab struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Display string `json:"display"`
	Call    string `json:"call"`
}

// value: one extension of this build, as a host or a person reads it: every name is an open string given by the
// extension itself, and this contract names none.
type Extension struct {
	Name    string `json:"name"`
	Summary string `json:"summary"`
	// value: `living`, or `outline` for one that is listed and not written: its names are what it will give.
	Status    string   `json:"status"`
	Grants    []string `json:"grants"`
	Kinds     []string `json:"kinds"`
	Calls     []string `json:"calls"`
	Keys      []string `json:"keys"`
	Tabs      []Tab    `json:"tabs"`
	Checks    []string `json:"checks"`
	Glances   []string `json:"glances"`
	Jobs      []string `json:"jobs"`
	Histories []string `json:"histories"`
}

type Build struct {
	API        int         `json:"api"`
	Extensions []Extension `json:"extensions"`
}

type NoInput struct{}

var Extensions = call.Declaration[NoInput, Build]{
	Name:    "engine.extensions",
	Summary: "List the extensions this build holds, and what each one adds.",
	Example: "engine extensions",
}
