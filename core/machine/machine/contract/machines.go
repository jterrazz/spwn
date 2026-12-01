package contract

import (
	"strings"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

type Machine struct {
	Name  string `json:"name"`
	State string `json:"state"`
	// value: the size of its disk in gigabytes; left out when the host said none.
	Disk      int  `json:"disk,omitempty"`
	Ephemeral bool `json:"ephemeral,omitempty"`
	// value: why no act of Spwn Next reaches the machine, which is shown and never acted on; left out for every other.
	Refused string `json:"refused,omitempty"`
}

// value: what a cleanup did: the throwaways it deleted, and the ones it left because they run.
type Cleaned struct {
	Deleted []string `json:"deleted"`
	Running []string `json:"running"`
}

type Fleet struct {
	Machines []Machine `json:"machines"`
	// value: whether a machine of the list is shown with why no act reaches it; left out when none is.
	Refused bool `json:"refused,omitempty"`
}

type Deleted struct {
	Name string `json:"name"`
}

// value: one page of a machine, as a face draws it: every field is an open string or number, given by whoever adds the page,
// and this contract names none of them. A page that says no code has a body of blocks; a face draws its icon beside
// it in the tree, and lists it at its order.
type Page struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Icon    string `json:"icon"`
	Order   int    `json:"order"`
	Pattern string `json:"pattern"`
	Call    string `json:"call"`
	Code    string `json:"code,omitempty"`
}

type Detail struct {
	Name  string `json:"name"`
	State string `json:"state"`
	Pages []Page `json:"pages"`
}

// value: what a command answered on a machine: not a call, since only the core runs one, for the part it hosts.
type Ran struct {
	Output string
	Exit   int
}

// value: the guest's own program of a machine, kept at the engine's build: the version it answers now, and whether
// it was written to get there.
type Program struct {
	Machine string `json:"machine"`
	Version string `json:"version"`
	Written bool   `json:"written"`
}

type FleetInput struct{}

type NameInput struct {
	Name string `json:"name" call:"argument" help:"the machine"`
}

var Read = call.Declaration[NameInput, Detail]{
	Name:    "machines.show",
	Summary: "Read one machine: its state, and every page this build shows for it.",
	Example: "machines show dev",
	Errors:  []failure.Mode{BadName, NoMachine, HostFailed},
	Far:     true,
}

var List = call.Declaration[FleetInput, Fleet]{
	Name:    "machines.list",
	Summary: "List the machines of this host, and the state of each.",
	Example: "machines list",
	Errors:  []failure.Mode{HostFailed},
	Far:     true,
}

var Start = call.Declaration[NameInput, Machine]{
	Name:    "machines.start",
	Summary: "Start a machine that is stopped.",
	Example: "machines start dev",
	Errors:  []failure.Mode{BadName, NoMachine, AlreadyRunning, TwoMacs, Unlocked, Unpinned, Unreached, Released, HostFailed},
	Far:     true,
}

type CreateInput struct {
	Name      string `json:"name" call:"argument" help:"the new machine"`
	Image     string `json:"image" call:"flag" help:"the image it is made from, an image of this Mac"`
	Ephemeral string `json:"ephemeral" call:"switch" help:"a throwaway machine: machines cleanup deletes it once stopped"`
	CPUs      string `json:"cpus" call:"flag" help:"processors; the image's when left out"`
	Memory    string `json:"memory" call:"flag" help:"memory, like 8G; the image's when left out"`
	Disk      string `json:"disk" call:"flag" help:"disk, like 256G, never under the image's; the image's when left out"`
	Mount     string `json:"mount" call:"flag" help:"folders of your home it shares at each start, by their path from it, apart by commas, like code/app,notes; never the home whole, a link, nor a folder of keys or of Spwn"`
}

var Create = call.Declaration[CreateInput, Machine]{
	Name:    "machines.create",
	Summary: "Make a machine from an image of this Mac, stopped, kept unless it is a throwaway.",
	Example: "machines create dev --image base-ubuntu --disk 100G",
	Errors:  []failure.Mode{BadName, BadSize, SmallDisk, BadMount, Taken, NoImage, Released, HostFailed},
}

type EditInput struct {
	Machine string `json:"machine" call:"argument" help:"the machine"`
	Name    string `json:"name" call:"flag" help:"its new name, which no machine holds; unchanged when left out"`
	CPUs    string `json:"cpus" call:"flag" help:"processors; unchanged when left out"`
	Memory  string `json:"memory" call:"flag" help:"memory, like 16G; unchanged when left out"`
	Disk    string `json:"disk" call:"flag" help:"disk, like 300G; it only grows"`
}

var Edit = call.Declaration[EditInput, Machine]{
	Name:    "machines.edit",
	Summary: "Rename or resize a stopped machine: its name, its processors, its memory, its disk, which only grows.",
	Example: "machines edit dev --memory 16G",
	Errors:  []failure.Mode{BadName, NoMachine, BadSize, SmallDisk, Taken, Running, Released, HostFailed},
}

var Restart = call.Declaration[MachineInput, Machine]{
	Name:    "machines.restart",
	Summary: "Stop a machine by its own shutdown, then start it again.",
	Example: "machines restart dev --yes",
	Errors:  []failure.Mode{BadName, NoMachine, TwoMacs, Released, HostFailed},
	Confirm: func(in MachineInput) confirmation.Action {
		return confirmation.Action{Consequence: "what runs on the machine " + in.Machine + " and was not saved"}
	},
}

type CleanupInput struct {
	Machine string `json:"machine" call:"argument,optional" help:"only this throwaway"`
}

var Cleanup = call.Declaration[CleanupInput, Cleaned]{
	Name:    "machines.cleanup",
	Summary: "Delete every throwaway machine that is stopped, or only those named, and name the ones that run, which stay.",
	Example: "machines cleanup --yes",
	Errors:  []failure.Mode{BadName, NoMachine, Kept, HostFailed},
	Confirm: func(CleanupInput) confirmation.Action {
		return confirmation.Action{Consequence: "every throwaway machine that is stopped, its disk and everything on it"}
	},
}

type MachineInput struct {
	Machine string `json:"machine" call:"argument" help:"the machine"`
}

var Stop = call.Declaration[MachineInput, Machine]{
	Name:    "machines.stop",
	Summary: "Stop a machine that runs, its disk kept.",
	Example: "machines stop dev --yes",
	Errors:  []failure.Mode{BadName, NoMachine, Released, HostFailed},
	Confirm: func(in MachineInput) confirmation.Action {
		return confirmation.Action{Consequence: "what runs on the machine " + in.Machine + " and was not saved"}
	},
}

var Delete = call.Declaration[NameInput, Deleted]{
	Name:    "machines.delete",
	Summary: "Delete a machine and its disk, for good.",
	Example: "machines delete dev --confirm dev",
	Errors:  []failure.Mode{BadName, NoMachine, Running, Released, HostFailed},
	Far:     true,
	Confirm: func(in NameInput) confirmation.Action {
		return confirmation.Action{Consequence: "the machine " + in.Name + ", its disk and everything on it"}
	},
	Names: "name",
}

type LogsInput struct {
	Machine string `json:"machine" call:"argument" help:"the machine"`
	Lines   string `json:"lines" call:"flag" help:"how many lines from the end, of its console and of what ran it each; 200 when left out, 0 is all"`
}

// value: what a machine's last run wrote on its console, then what ran it said of that run, each line screened: a
// secret of a shape the program knows reads as its marker.
type Console struct {
	Name  string   `json:"name"`
	Lines []string `json:"lines"`
}

var Logs = call.Declaration[LogsInput, Console]{
	Name:    "machines.logs",
	Summary: "Read what a machine's last run wrote on its console, then what ran it said of that run; it changes nothing.",
	Example: "machines logs dev --lines 50",
	Errors:  []failure.Mode{BadName, NoMachine, BadLines, Released, HostFailed},
	Far:     true,
}

type CopyInput struct {
	Source      string `json:"source" call:"argument" help:"what is copied: a file or a folder of this Mac, by its path, or of a machine, as <machine>:<path>"`
	Destination string `json:"destination" call:"argument" help:"where it goes: a path of this Mac or <machine>:<path>; a folder there takes it under its own name"`
	Overwrite   string `json:"overwrite" call:"switch" help:"replace what is already at the destination, a file or a folder, whole: a folder is never merged into the one there"`
}

// value: what a copy did: the file read, where it landed, and how many bytes it holds.
type Copied struct {
	Source      string `json:"source"`
	Destination string `json:"destination"`
	Bytes       int    `json:"bytes"`
}

var Copy = call.Declaration[CopyInput, Copied]{
	Name:    "machines.cp",
	Summary: "Copy a file or a folder between this Mac and a machine, or between two machines; what is there is replaced whole only when it is asked.",
	Example: "machines cp ./report.pdf build:~/Documents/",
	Errors:  []failure.Mode{BadPath, BadName, NoMachine, NotRunning, Exists, Unpinned, Unreached, Released, HostFailed},
	Far:     true,
	Here:    func(in CopyInput) bool { return OfThisMac(in.Source) || OfThisMac(in.Destination) },
}

// value: whether an end of a copy is a path of this Mac rather than `<machine>:<path>`: it holds no colon, or a slash
// comes before its first one.
func OfThisMac(end string) bool {
	machine, _, onMachine := strings.Cut(end, ":")
	return !onMachine || strings.Contains(machine, "/")
}

// value: how the owner's ssh reaches a machine of this Mac: its name, the host it is written as in Spwn's own ssh
// configuration, that file, and the address of the machine now, which `internal pipe` carries a session to.
type Reached struct {
	Machine string `json:"machine"`
	Address string `json:"address"`
	Config  string `json:"config"`
}

// value: a command run in a machine: its words, each kept one word, never read by a shell of this Mac.
type ExecInput struct {
	Machine string   `json:"machine" call:"argument" help:"the machine"`
	Command []string `json:"command" call:"words" help:"the command and its arguments, after --, each one word in the machine"`
}

var SSH = call.Declaration[MachineInput, Reached]{
	Name:    "machines.ssh",
	Summary: "Open a terminal session in a machine of this Mac, as its user, through your own ssh and the host key pinned for it.",
	Example: "machines ssh dev",
	Errors:  []failure.Mode{BadName, NoMachine, Elsewhere, NotRunning, Unpinned, Released, HostFailed},
}

var Exec = call.Declaration[ExecInput, Reached]{
	Name:    "machines.exec",
	Summary: "Run one command in a machine of this Mac and print its output; the exit code is the command's.",
	Example: "machines exec dev -- uname -a",
	Errors:  []failure.Mode{BadName, BadCommand, NoMachine, Elsewhere, NotRunning, Unpinned, Released, HostFailed},
}

var Watch = call.Declaration[FleetInput, Fleet]{
	Name:    "machines.watch",
	Summary: "Answer the fleet, then again each time a machine changes.",
	Example: "machines watch",
	Errors:  []failure.Mode{HostFailed},
	Far:     true,
}
