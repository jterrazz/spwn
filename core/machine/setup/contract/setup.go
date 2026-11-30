package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: what the first run is given: the name of this Mac, kept when it is left out.
type Init struct {
	Name string `json:"name" call:"flag" help:"the name of this Mac, as other devices will see it; the one it has is kept when it is left out"`
}

// value: what the first run left: the name of this Mac and where it came from, `machinefile` or `memory`, and every
// folder of the program's data it holds, each made when it was not there.
type Setup struct {
	Name    string   `json:"name"`
	From    string   `json:"from"`
	Folders []string `json:"folders"`
}

var (
	Unnamed = failure.Mode{
		Code:   "setup.unnamed",
		Type:   failure.Refused,
		When:   "this Mac has no name yet, and none was given",
		Repair: "give it one with spwn init --name <name>",
	}
	BadName = failure.Mode{
		Code:   "setup.bad-name",
		Type:   failure.Refused,
		When:   "a name is lowercase letters, digits and dashes, a letter first and no dash last, at most 63 of them",
		Repair: "give a name like macbook or mac-mini with --name",
	}
	Declared = failure.Mode{
		Code:   "setup.declared",
		Type:   failure.Refused,
		When:   "the Machinefile this Mac follows gives its name under `preferences:`, and the file wins, which Spwn never rewrites",
		Repair: "write the name in the file it follows, then apply it with spwn machinefile apply",
	}
	NoHome = failure.Mode{
		Code:   "setup.no-home",
		Type:   failure.Refused,
		When:   "the home of this account is not an absolute path written clean, so the program has no folder of data",
		Repair: "run it from an account whose HOME is an absolute path",
	}
)

var InitOf = call.Declaration[Init, Setup]{
	Name:    "setup.init",
	Summary: "Make this computer known to Spwn, safe to run again: it names it and prepares Spwn's folders.",
	Example: "init --name macbook",
	Errors:  []failure.Mode{Unnamed, BadName, Declared, NoHome},
}
