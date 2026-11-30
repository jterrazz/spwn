package contract

import (
	"spwn.sh/core/kernel/call"
)

// value: one thing a machine needs from its owner, as the needs brick read it on this Mac: its id, the check that
// found it, its tone, what it says, the repair in words, and whether `needs fix` runs a call for it.
type Need struct {
	ID     string `json:"id"`
	Check  string `json:"check"`
	Tone   string `json:"tone"`
	Says   string `json:"says"`
	Repair string `json:"repair"`
	Fixes  bool   `json:"fixes"`
	Unread bool   `json:"unread"`
}

// value: one line a page says of a machine where it is not open: the page that says it, its title, and the line.
type Line struct {
	Page  string `json:"page"`
	Title string `json:"title"`
	Says  string `json:"says"`
}

// value: everything a machine needs from its owner, ranked, then the line each page says of it.
type Overview struct {
	Machine string `json:"machine"`
	Needs   []Need `json:"needs"`
	Lines   []Line `json:"lines"`
}

type Briefs struct {
	Machine string `json:"machine"`
	Lines   []Line `json:"lines"`
}

type NoInput struct{}

var Brief = call.Declaration[NoInput, Briefs]{
	Name:    "overview.brief",
	Summary: "Read the one line each page of the program says of a machine, for the overview and the menu bar.",
	Example: "overview brief dev",
}

var Read = call.Declaration[NoInput, Overview]{
	Name:    "overview.read",
	Summary: "Read everything a machine needs from its owner, ranked, each need with its repair, and the line each page says of it.",
	Example: "overview read dev",
	Far:     true,
}
