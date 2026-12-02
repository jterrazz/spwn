package contract

import (
	"spwn.sh/core/engine/host"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

// value: the extension a switch turns, by the name it gives itself, and the machine it is turned for.
type Turned struct {
	Extension string `json:"extension" call:"argument" help:"the name of an extension of this build, as extensions list says it"`
	Machine   string `json:"machine" call:"flag" short:"m" help:"the machine to turn it for"`
}

// value: an extension of this build as it now stands on one machine: on, or off.
type Switched struct {
	Extension string `json:"extension"`
	Machine   string `json:"machine"`
	On        bool   `json:"on"`
}

// value: one switch as the memory keeps it: whether an extension is on for one machine.
type Switch struct {
	On bool
}

var SwitchDocument = schema.Document[Switch]{
	Kind:    "switch",
	Address: "core/engine/engine/README.md",
	Root: schema.Object("a switch", "Whether one extension is on for one machine.", func(s *Switch, f *schema.Fields) {
		schema.Required(f, "on", &s.On, schema.Bool(), "whether the extension is on for the machine", schema.Label)
	}),
}

// value: the key of a Machinefile that says which extensions are on for the machine that follows it, each by its
// name, `on` or `off`; an extension the file does not name is on.
const SwitchesKey = "extensions"

var (
	Declared = failure.Mode{
		Code:   "engine.declared",
		Type:   failure.Refused,
		When:   "the Machinefile the machine follows names this extension under `extensions:`, and the file wins, which Spwn never rewrites: write this line there instead",
		Repair: "write the line in the file it follows, then apply it with `spwn machinefile apply`",
	}
	Unnamed = failure.Mode{
		Code:   "engine.no-machine-named",
		Type:   failure.Refused,
		When:   "no machine was named, and this terminal works on none",
		Repair: "name the machine with --machine",
	}
	BadSwitches = failure.Mode{
		Code:   "engine.bad-switches",
		Type:   failure.Refused,
		When:   "what the key `extensions` holds is not each extension of this build by its name, `on` or `off`",
		Repair: "write under `extensions:` one line per extension, its name then `on` or `off`, as `extensions list` names them",
	}
)

var On = call.Declaration[Turned, Switched]{
	Name:    "extensions.on",
	Summary: "Turn an extension on for one machine: its pages come back in that machine's navigation.",
	Example: "extensions on example --machine linux-dev",
	Errors:  []failure.Mode{NoExtension, Unnamed, Declared, BadSwitches, host.NoMachine, host.Unreachable},
}

var Off = call.Declaration[Turned, Switched]{
	Name:    "extensions.off",
	Summary: "Turn an extension off for one machine: it leaves that machine's navigation, and nothing it holds is deleted.",
	Example: "extensions off example --machine linux-dev",
	Errors:  []failure.Mode{NoExtension, Unnamed, Declared, BadSwitches, host.NoMachine, host.Unreachable},
}
