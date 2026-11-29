package gitsigning

import (
	"errors"

	"spwn.sh/core/plugin"
)

// invariant: signing is on or off, and nothing else; each is the steps that make it so, which the core runs. Both
// values write the same two keys, so the one undo takes back either: a key it unsets is always there.
func Effect() plugin.Effect {
	return plugin.Effect{
		Name:    "git-signing",
		Summary: "Whether the machine signs its commits, with its own key.",
		Set:     signing,
		Undo: []plugin.Step{
			{Does: "sign as git does by default", Run: []string{"git", "config", "--global", "--unset-all", "commit.gpgsign"}},
			{Does: "sign with the format git uses by default", Run: []string{"git", "config", "--global", "--unset-all", "gpg.format"}},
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
		{Does: "sign with the machine's own key", Run: []string{"git", "config", "--global", "gpg.format", "ssh"}},
		{Does: does, Run: []string{"git", "config", "--global", "commit.gpgsign", sign}},
	}, nil
}
