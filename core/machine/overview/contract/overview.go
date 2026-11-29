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

type NoInput struct{}

var Read = call.Declaration[NoInput, Overview]{
	Name:    "overview.read",
	Summary: "Read everything a machine needs from its owner, each finding with its repair.",
	Example: "overview read dev",
}
