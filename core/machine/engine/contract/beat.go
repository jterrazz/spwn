package contract

import (
	"spwn.sh/core/extension/host"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

type OnMachine struct {
	Machine string `json:"machine" call:"argument" help:"the machine"`
}

// value: one beat of the clock on a machine: every job that was run, each named after the part that gives it.
type Beat struct {
	Machine string   `json:"machine"`
	Jobs    []string `json:"jobs"`
}

var BeatOf = call.Declaration[OnMachine, Beat]{
	Name:    "engine.beat",
	Summary: "Run once, on a machine, every job the parts of the program do on the clock.",
	Example: "engine beat dev",
	Errors:  []failure.Mode{JobFailed, host.NoMachine, host.Unreachable},
}

var JobFailed = failure.Mode{
	Code:   "engine.job-failed",
	Type:   failure.Failed,
	When:   "a job did not do its work on the machine; every other job was run",
	Repair: "read what the job says, check that the machine is running, then wait for the next beat",
}
