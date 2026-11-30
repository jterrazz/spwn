package contract

import "spwn.sh/core/kernel/call"

// value: one thing a machine needs from its owner: the check that found it, what it says, and the repair.
type Finding struct {
	Check  string `json:"check"`
	Says   string `json:"says"`
	Repair string `json:"repair"`
}

type Overview struct {
	Machine  string    `json:"machine"`
	Findings []Finding `json:"findings"`
}

// value: one line a page says of a machine where it is not open: the page that says it, its title, and the line.
type Line struct {
	Page  string `json:"page"`
	Title string `json:"title"`
	Says  string `json:"says"`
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
	Summary: "Read everything a machine needs from its owner, each finding with its repair.",
	Example: "overview read dev",
}
