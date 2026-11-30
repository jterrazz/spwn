package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

// value: one preference of the owner as the program reads it for this Mac: its value, and where the value came from,
// `machinefile`, `memory` or `default`.
type Preference struct {
	Name    string `json:"name"`
	Value   string `json:"value"`
	From    string `json:"from"`
	Summary string `json:"summary"`
}

// value: a line under `preferences:` that the program does not read, with what to write instead.
type Unread struct {
	Key     string `json:"key"`
	Instead string `json:"instead"`
}

// value: the preferences of this Mac as the program reads them: the Machinefile it follows, empty when it follows
// none, each preference in a fixed order, and each line of that file the program does not read.
type Preferences struct {
	File   string       `json:"file"`
	Keys   []Preference `json:"keys"`
	Unread []Unread     `json:"unread"`
}

// value: one preference as the memory keeps it: the value its owner gave.
type Given struct {
	Value string
}

var PreferenceDocument = schema.Document[Given]{
	Kind:    "preference",
	Address: "core/engine/engine/README.md",
	Root: schema.Object("a preference", "The value its owner gave one preference of this Mac.", func(k *Given, f *schema.Fields) {
		schema.Required(f, "value", &k.Value, schema.String(schema.NonEmpty()), "the value the owner gave", schema.Label)
	}),
}

// value: the key of a Machinefile under which the Mac that follows it reads its preferences, each by its name.
const PreferencesKey = "preferences"

// value: where a preference's value came from, in the order it is read.
const (
	FromMachinefile = "machinefile"
	FromMemory      = "memory"
	FromDefault     = "default"
)

// value: the name of this Mac, as other devices see it.
const NamePreference = "name"

var (
	BadPreferences = failure.Mode{
		Code:   "engine.bad-preferences",
		Type:   failure.Refused,
		When:   "what the key `preferences` holds is not one line per preference, its name then its value as text",
		Repair: "write under `preferences:` one line per preference, as `spwn preferences show` names them",
	}
	PreferenceDeclared = failure.Mode{
		Code:   "engine.preference-declared",
		Type:   failure.Refused,
		When:   "the Machinefile this Mac follows gives this preference under `preferences:`, and the file wins, which Spwn never rewrites: write this line there instead",
		Repair: "write the line in the file it follows, then apply it with `spwn machinefile apply`",
	}
)

var PreferencesOf = call.Declaration[NoInput, Preferences]{
	Name:    "preferences.show",
	Summary: "Read the preferences of this Mac: each one, its value, and whether the Machinefile, the memory or the default gave it; then each line under `preferences:` the program does not read, with what to write instead.",
	Example: "preferences show",
	Errors:  []failure.Mode{BadPreferences},
}
