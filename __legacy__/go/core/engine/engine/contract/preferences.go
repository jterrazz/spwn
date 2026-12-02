package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: a line of the preferences file that the program does not read, with what to write instead.
type Unread struct {
	Key     string `json:"key"`
	Instead string `json:"instead"`
}

// value: the preferences file of the owner as the program reads it: where it is, said from `~/`, whether it is
// there, and each line of it the program does not read, with what to write instead.
type Preferences struct {
	File   string   `json:"file"`
	Found  bool     `json:"found"`
	Unread []Unread `json:"unread"`
}

var (
	BadPreferences = failure.Mode{
		Code:   "engine.bad-preferences",
		Type:   failure.Refused,
		When:   "the preferences file is not one line per preference, its name then its value",
		Repair: "open the file spwn preferences show names in your editor, and write one line per preference, its name then its value",
	}
	UnreadablePreferences = failure.Mode{
		Code:   "engine.unreadable-preferences",
		Type:   failure.Failed,
		When:   "the preferences file is there but could not be read",
		Repair: "check that the file and its folder are yours and readable, then run it again",
	}
)

var PreferencesOf = call.Declaration[NoInput, Preferences]{
	Name:    "preferences.show",
	Summary: "Read the preferences file of the owner as Spwn reads it, never writing it, and each line of it Spwn does not read, with what to write instead.",
	Example: "preferences show",
	Errors:  []failure.Mode{BadPreferences, UnreadablePreferences},
}

// value: the declaration of `preferences edit`, which no engine answers: the command line binds it to the owner's
// editor, run at his terminal on his preferences file, which Spwn never writes, and reads its words and its help by
// it, as it reads every command.
var EditOf = call.Declaration[NoInput, NoInput]{
	Name:    "preferences.edit",
	Summary: "Open your preferences file in your editor; Spwn never writes it for you (it only makes its folder, 0700, when it is missing, so the editor can save).",
	Example: "preferences edit",
	Errors:  []failure.Mode{Homeless},
}

var Homeless = failure.Mode{
	Code:   "engine.no-home",
	Type:   failure.Refused,
	When:   "the home of this account is not an absolute path written clean, so it holds no preferences file to open",
	Repair: "run it from an account whose HOME is an absolute path",
}
