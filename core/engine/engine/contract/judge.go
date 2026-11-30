package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: the extension API a face speaks, as the number `extensions list` answers under `api`.
type Speaks struct {
	API string `json:"api" call:"flag" help:"the extension API the face speaks, a whole number"`
}

// value: whether a face that speaks an extension API can read this engine; when it cannot, the engine's own sentence
// value: says which side is older and what to do.
type Verdict struct {
	Compatible bool   `json:"compatible"`
	Says       string `json:"says,omitempty"`
}

var BadAPI = failure.Mode{
	Code:   "engine.bad-api",
	Type:   failure.Refused,
	When:   "the extension API given is not a whole number",
	Repair: "give the number of the extension API the face speaks, as `extensions list` says it under api",
}

var JudgeOf = call.Declaration[Speaks, Verdict]{
	Name:    "engine.judge",
	Summary: "Judge whether a face that speaks an extension API can read this engine, and say what to do when it cannot.",
	Example: "engine judge --api 19",
	Errors:  []failure.Mode{BadAPI},
}
