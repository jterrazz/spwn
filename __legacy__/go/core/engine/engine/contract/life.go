package contract

import (
	"spwn.sh/core/engine/host"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

type OpenInput struct {
	Background string `json:"background" call:"switch" help:"open without showing the window, the menu bar only"`
}

// value: the declaration of `open`, which no engine answers, since no engine runs before it: the command line binds
// it to the start of the desktop app, and reads its words, its switch and its help by it, as it reads every command.
var OpenOf = call.Declaration[OpenInput, NoInput]{
	Name:    "engine.open",
	Summary: "Open Spwn: the app starts, and with it everything the command line needs.",
	Example: "open --background",
}

type QuitInput struct {
	StopMachines string `json:"stop-machines" call:"switch" help:"stop every running machine first, its disk kept"`
}

// value: what quitting did to the machines: the ones it stopped first, when that was asked; every other machine is
// left as it is, and a plain quit lists none.
type Quit struct {
	Stopped []string `json:"stopped"`
}

var MachinesUnread = failure.Mode{
	Code:   "engine.machines-unread",
	Type:   failure.Failed,
	When:   "the machines could not be listed, so none was stopped and Spwn stays open",
	Repair: "run doctor, which says whether the program that runs the machines answers, then quit again",
}

var MachineKept = failure.Mode{
	Code:   "engine.machine-kept",
	Type:   failure.Refused,
	When:   "this machine is still run by the released Spwn, so it was not stopped and Spwn stays open",
	Repair: "stop it from the released Spwn, which runs it, or quit without --stop-machines",
}

var QuitOf = call.Declaration[QuitInput, Quit]{
	Name:    "engine.quit",
	Summary: "Close Spwn: its engine ends once every call it took has answered, and the machines that run keep running unless it is asked to stop them first.",
	Example: "quit --stop-machines --yes",
	Errors:  []failure.Mode{MachinesUnread, MachineKept, host.NoMachine, host.Unreachable},
	Confirm: func(in QuitInput) confirmation.Action {
		if in.StopMachines != "" {
			return confirmation.Action{Consequence: "every running machine stops, its disk kept, then Spwn closes, and what it shares from this Mac ends with it"}
		}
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
	Follow    string `json:"follow" call:"switch" short:"f" help:"keep printing new lines until Ctrl-C"`
	Lines     string `json:"lines" call:"flag" short:"n" help:"how many lines from the end, 50 when not given; 0 is every line"`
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
	Summary: "Print what Spwn itself wrote while it ran, newest last, read from its own folder whether it is open or not, and the lines it writes next while it follows.",
	Example: "logs --since 1h --lines 20 --follow",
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

// value: what doctor judges that only its caller knows: the folders the caller's terminal searches for a program, as
// its PATH holds them. The command line sends its own.
type DoctorInput struct {
	Path string `json:"path" call:"flag" help:"the folders a terminal searches for programs, as its PATH holds them; the command line sends its own"`
}

var DoctorOf = call.Declaration[DoctorInput, Doctor]{
	Name:    "engine.doctor",
	Summary: "Check that Spwn can work on this Mac, open or not: what is wrong is said with its repair, and the checks that need Spwn open are named when it is not.",
	Example: "doctor --json",
}
