package contract

import (
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: what `use` is given: the machine every later command of this terminal runs on, `-` for the one it used
// before, none to read which it uses.
type UseInput struct {
	Machine string `json:"machine" call:"argument,optional" help:"the machine every later command of this terminal runs on, or - for the one it used before; none to say which it uses"`
}

// value: the machine a terminal works on, as `use` answers it: the terminal, the machine, the one it used before,
// and when it was chosen, written in RFC 3339; the machine is This Mac, and the rest empty, when the terminal chose
// none or the command runs in no terminal.
type Used struct {
	Terminal string `json:"terminal"`
	Machine  string `json:"machine"`
	Before   string `json:"before"`
	Since    string `json:"since"`
}

// value: what one terminal chose with `use`, as the folder of Spwn's state keeps it, one file per terminal: the
// machine its later commands run on, empty for This Mac, the one it used before, empty for This Mac, and when it
// chose, written in RFC 3339. The command line writes it, and a rename of a machine rewrites it.
type Choice struct {
	Machine string `json:"machine,omitempty"`
	Before  string `json:"before,omitempty"`
	Since   string `json:"since,omitempty"`
}

// value: the folder of Spwn's state the choices are kept in, one file per terminal named by it; and the file in it
// that keeps, by old name, the new name of each machine renamed while a choice that names it could not be rewritten.
const (
	UseFolder = "use"
	Renames   = "renamed.json"
)

// value: the machine a terminal works on when it chose no other, and `use -` may bring it back to: a command is
// never redirected to it, since it is where every command runs without `use`.
const Here = extension.ThisMac

var (
	NoTerminal = failure.Mode{
		Code:   "engine.no-terminal",
		Type:   failure.Refused,
		When:   "this command runs in no terminal, so there is no terminal for Spwn to keep a machine for",
		Repair: "give the command its machine with --on <machine>",
	}
	NoneBefore = failure.Mode{
		Code:   "engine.none-before",
		Type:   failure.Refused,
		When:   "this terminal used no other machine before",
		Repair: "name the machine: spwn use <machine>",
	}
	Unkept = failure.Mode{
		Code:   "engine.use-unkept",
		Type:   failure.Failed,
		When:   "the machine this terminal uses could not be read or kept in the folder of Spwn's state",
		Repair: "check that the folder of Spwn's state is below your home and yours, then run it again",
	}
)

// value: the declaration of `use`, which no engine answers, since it is the state of one terminal and works with
// Spwn closed: the command line binds it to the choice it keeps for each terminal, and reads its words and its help
// by it, as it reads every command.
var UseOf = call.Declaration[UseInput, Used]{
	Name:    "engine.use",
	Summary: "Make every later command of this terminal run on another machine, as --on would; bare, say which machine this terminal uses.",
	Example: "use mini/build",
	Errors:  []failure.Mode{NoTerminal, NoneBefore, Unkept},
}
