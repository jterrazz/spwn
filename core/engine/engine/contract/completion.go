package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: what `completion` is given: the shell whose script it prints.
type CompletionInput struct {
	Shell string `json:"shell" call:"argument" help:"the shell the script is for: zsh, bash or fish"`
}

var NoShell = failure.Mode{
	Code:   "engine.no-shell",
	Type:   failure.Refused,
	When:   "no script of completion is written for this shell",
	Repair: "name zsh, bash or fish",
}

// value: the declaration of `completion`, which no engine answers: the command line binds it to the script it writes
// from the declaration of every command, and reads its words, its argument and its help by it, as it reads every
// command.
var CompletionOf = call.Declaration[CompletionInput, NoInput]{
	Name:    "engine.completion",
	Summary: "Print the script that makes Tab complete Spwn's commands and their options in your shell; add it to your shell yourself, since Spwn edits no file of yours.",
	Example: "completion zsh",
	Errors:  []failure.Mode{NoShell},
}
