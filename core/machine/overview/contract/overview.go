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

// value: one line the menu bar says of a machine: the glance that says it, its title, and the line.
type Line struct {
	Glance string `json:"glance"`
	Title  string `json:"title"`
	Says   string `json:"says"`
}

type Glances struct {
	Machine string `json:"machine"`
	Lines   []Line `json:"lines"`
}

type NoInput struct{}

var Glance = call.Declaration[NoInput, Glances]{
	Name:    "overview.glance",
	Summary: "Read the one line each part of the program says of a machine, for the menu bar.",
	Example: "overview glance dev",
}

var Read = call.Declaration[NoInput, Overview]{
	Name:    "overview.read",
	Summary: "Read everything a machine needs from its owner, each finding with its repair.",
	Example: "overview read dev",
}
