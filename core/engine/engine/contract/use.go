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
// none.
type Used struct {
	Terminal string `json:"terminal"`
	Machine  string `json:"machine"`
	Before   string `json:"before"`
	Since    string `json:"since"`
}

// value: the machine a terminal works on when it chose no other, and `use -` may bring it back to: a command is
// never redirected to it, since it is where every command runs without `use`.
const Here = extension.ThisMac

var (
	NoTerminal = failure.Mode{
		Code:   "engine.no-terminal",
		Type:   failure.Refused,
		When:   "this terminal has no name, so Spwn cannot keep its machine apart from another terminal's",
		Repair: "name this terminal with a word in SPWN_CLI_TERMINAL, export SPWN_CLI_TERMINAL=work, or give each command its machine with --on",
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
