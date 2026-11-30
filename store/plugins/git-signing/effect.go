package gitsigning

import (
	"errors"

	"spwn.sh/core/plugin"
)

// value: the file of its own the keys of signing are written to, a path from the home, read by git through one
// `include.path` line of the global configuration.
const own = ".config/git/spwn-signing"

// invariant: signing is on or off, and nothing else; each is the steps that make it so, which the core runs. Its keys
// are written to a file of its own, read through one include after the user's, so a key the user already had is
// never read, saved or deleted: the undo takes back the include and the file, whatever value was set.
func Effect() plugin.Effect {
	return plugin.Effect{
		Name:    "git-signing",
		Summary: "Whether the machine signs its commits, with its own key.",
		Set:     signing,
		Undo: []plugin.Step{
			{Does: "stop reading the signing spwn wrote", Run: []string{"git", "config", "--global", "--fixed-value", "--unset-all", "include.path", own}},
			{Does: "remove the file of the signing spwn wrote", Run: []string{"rm", "-f", own}},
		},
	}
}

func signing(value string) ([]plugin.Step, error) {
	var sign, does string
	switch value {
	case "on":
		sign, does = "true", "sign every commit"
	case "off":
		sign, does = "false", "sign no commit"
	default:
		return nil, errors.New("it is `on` or `off`")
	}
	return []plugin.Step{
		{Does: "sign with the machine's own key", Run: []string{"git", "config", "--file", own, "gpg.format", "ssh"}},
		{Does: does, Run: []string{"git", "config", "--file", own, "commit.gpgsign", sign}},
		{Does: "read the signing after the user's own keys", Run: []string{"git", "config", "--global", "--add", "include.path", own}},
	}, nil
}
