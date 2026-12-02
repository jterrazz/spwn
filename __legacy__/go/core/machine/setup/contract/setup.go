package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

// value: what the first run is given: the name of this Mac, kept when it is left out.
type Init struct {
	Name string `json:"name" call:"flag" help:"the name of this Mac, as other devices will see it; the one it has is kept when it is left out"`
}

// value: what the first run left: the name of this Mac, and every folder of the program's data it holds, each made
// when it was not there.
type Setup struct {
	Name    string   `json:"name"`
	Folders []string `json:"folders"`
}

// value: the name of this Mac as the memory keeps it, one record: Spwn's state, never a file of the owner.
type Named struct {
	Name string
}

var NamedDocument = schema.Document[Named]{
	Kind:    "this-mac",
	Address: "core/machine/setup/README.md",
	Root: schema.Object("this Mac", "The name of this Mac, as `spwn init` gave it.", func(n *Named, f *schema.Fields) {
		schema.Required(f, "name", &n.Name, schema.String(schema.NonEmpty()), "the name other devices see it by", schema.Label)
	}),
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
	Errors:  []failure.Mode{Unnamed, BadName, NoHome},
}
