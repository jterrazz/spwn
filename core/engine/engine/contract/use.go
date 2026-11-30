package contract

import (
	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

// value: what `use` is given: the machine a terminal works on from now, `-` for the one it used before, none to read
// which it uses; and the terminal, which the command line sends as its configuration names it.
type UseInput struct {
	Machine  string `json:"machine" call:"argument,optional" help:"the machine every later command of this terminal runs on, or - for the one it used before; none to say which it uses"`
	Terminal string `json:"terminal" call:"flag" help:"the terminal that chooses, as SPWN_CLI_TERMINAL names it; the command line sends its own"`
}

// value: the machine a terminal works on, as the memory keeps it and `use` answers it: the terminal, the machine, the
// one it used before, This Mac at its first choice, and when it was chosen, written in RFC 3339; the machine is
// empty, and the rest with it, when the terminal chose none.
type Used struct {
	Terminal string `json:"terminal"`
	Machine  string `json:"machine"`
	Before   string `json:"before"`
	Since    string `json:"since"`
}

// value: the machine a terminal works on when it chose no other, and `use -` may bring it back to: a command is
// never redirected to it, since it is where every command runs without `use`.
const Here = extension.ThisMac

var UsedDocument = schema.Document[Used]{Kind: "used", Address: "core/engine/engine/README.md", Root: schema.Object("a machine a terminal uses", "The machine every later command of one terminal runs on, as spwn use chose it.", func(u *Used, f *schema.Fields) {
	schema.Required(f, "terminal", &u.Terminal, schema.String(schema.NonEmpty()), "the terminal that chose, as SPWN_CLI_TERMINAL names it", schema.Label)
	schema.Required(f, "machine", &u.Machine, schema.String(schema.NonEmpty()), "the machine it runs on", schema.Label)
	schema.Required(f, "before", &u.Before, schema.String(schema.NonEmpty()), "the machine it used before, This Mac at its first choice", schema.Label)
	schema.Required(f, "since", &u.Since, schema.String(schema.NonEmpty()), "when it was chosen", schema.Label)
})}

var (
	NoTerminal = failure.Mode{
		Code:   "engine.no-terminal",
		Type:   failure.Refused,
		When:   "this terminal has no name, so Spwn cannot keep its machine apart from another terminal's",
		Repair: "load the shell block spwn completion prints, which names each terminal in SPWN_CLI_TERMINAL",
	}
	NoneBefore = failure.Mode{
		Code:   "engine.none-before",
		Type:   failure.Refused,
		When:   "this terminal used no other machine before",
		Repair: "name the machine: spwn use <machine>",
	}
)

var UseOf = call.Declaration[UseInput, Used]{
	Name:    "engine.use",
	Summary: "Make every later command of this terminal run on another machine, as --on would; bare, say which machine this terminal uses.",
	Example: "use build",
	Errors:  []failure.Mode{NoTerminal, NoneBefore, host.NoMachine, host.Unreachable},
}
