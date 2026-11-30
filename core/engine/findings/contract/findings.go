package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

type NoInput struct{}

// value: one thing that needs the owner: the machine it is about, the check that found it, what it says and the
// repair, and whether the check could not be read at all.
type Need struct {
	Machine string `json:"machine"`
	Check   string `json:"check"`
	Says    string `json:"says"`
	Repair  string `json:"repair"`
	Unread  bool   `json:"unread"`
}

// value: how many needs one machine has, in the order the machines are listed.
type Count struct {
	Machine string `json:"machine"`
	Needs   int    `json:"needs"`
}

type Needs struct {
	Needs  []Need  `json:"needs"`
	Counts []Count `json:"counts"`
}

var Unread = failure.Mode{
	Code:   "findings.fleet-unread",
	Type:   failure.Failed,
	When:   "the machines could not be listed, so what they need could not be read",
	Repair: "run `machines list` to read why, then list what needs you again",
}

var List = call.Declaration[NoInput, Needs]{
	Name:    "needs.list",
	Summary: "List what needs the owner on every machine that is there, ranked, and counted per machine.",
	Example: "needs list",
	Errors:  []failure.Mode{Unread},
}
