package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: what quitting leaves as it is: every machine the program knows, which keeps running when it ran.
type Quit struct {
	Kept []string `json:"kept"`
}

var QuitOf = call.Declaration[NoInput, Quit]{
	Name:    "engine.quit",
	Summary: "Close Spwn: its engine ends once every call it took has answered, and the machines that run keep running.",
	Example: "quit --yes",
	Confirm: func(NoInput) confirmation.Action {
		return confirmation.Action{Consequence: "Spwn closes, and what it shares from this Mac ends with it, while its machines keep running"}
	},
}

// value: the engine as it comes back: the same process, which the parent that holds it never sees end.
type Restart struct {
	PID int `json:"pid"`
}

var RestartOf = call.Declaration[NoInput, Restart]{
	Name:    "engine.restart",
	Summary: "Close and open Spwn again: every call it took answers first, then its engine starts again in the same process, and the machines that run keep running.",
	Example: "restart",
}

// value: what the log of the engine is read for: how many lines from its end, how far back, and the part that wrote
// them.
type LogsInput struct {
	Lines     string `json:"lines" call:"flag" help:"how many lines from the end, 50 when not given; 0 is every line"`
	Since     string `json:"since" call:"flag" help:"only the lines newer than that: a number then m, h or d, as 30m, 2h or 7d"`
	Extension string `json:"extension" call:"flag" help:"only the lines one extension wrote, by its name"`
}

// value: one line the engine wrote while it ran: when, the part of the program it is about, `engine` for its own
// life, and what it says.
type Line struct {
	At   string `json:"at"`
	From string `json:"from"`
	Says string `json:"says"`
}

type Logs struct {
	Lines []Line `json:"lines"`
}

var (
	BadLines = failure.Mode{
		Code:   "engine.bad-lines",
		Type:   failure.Refused,
		When:   "the number of lines is not a whole number from 0",
		Repair: "give --lines a whole number, 0 for every line",
	}
	BadSince = failure.Mode{
		Code:   "engine.bad-since",
		Type:   failure.Refused,
		When:   "how far back is not a number followed by m, h or d",
		Repair: "give --since a duration such as 30m, 2h or 7d",
	}
	LogsUnread = failure.Mode{
		Code:   "engine.logs-unread",
		Type:   failure.Failed,
		When:   "the log Spwn writes could not be read from a folder of its own",
		Repair: "run doctor, which says what stands at the place of Spwn's state and how to repair it",
	}
)

var LogsOf = call.Declaration[LogsInput, Logs]{
	Name:    "engine.logs",
	Summary: "Print what Spwn itself wrote while it ran, newest last, read from its own folder whether it is open or not.",
	Example: "logs --since 1h --lines 20",
	Errors:  []failure.Mode{BadLines, BadSince, LogsUnread},
}

// value: one thing that keeps Spwn from working on this Mac, with how to repair it.
type Finding struct {
	Check  string `json:"check"`
	Says   string `json:"says"`
	Repair string `json:"repair"`
}

// value: what is wrong, one finding per check that failed: none when Spwn can work here.
type Doctor struct {
	Findings []Finding `json:"findings"`
}

var DoctorOf = call.Declaration[NoInput, Doctor]{
	Name:    "engine.doctor",
	Summary: "Check that Spwn can work on this Mac, open or not: what is wrong is said with its repair, and the checks that need Spwn open are named when it is not.",
	Example: "doctor --json",
}
