package gitsigning

import (
	"errors"

	"spwn.sh/core/plugin"
)

// invariant: signing is on or off, and nothing else; each is the steps that make it so, which the core runs.
func Effect() plugin.Effect {
	return plugin.Effect{
		Name:    "git-signing",
		Summary: "Whether the machine signs its commits, with its own key.",
		Set:     signing,
		Undo:    unsigned(),
	}
}

func signing(value string) ([]plugin.Step, error) {
	switch value {
	case "on":
		return []plugin.Step{
			{Does: "sign with the machine's own key", Run: []string{"git", "config", "--global", "gpg.format", "ssh"}},
			{Does: "sign every commit", Run: []string{"git", "config", "--global", "commit.gpgsign", "true"}},
		}, nil
	case "off":
		return unsigned(), nil
	}
	return nil, errors.New("it is `on` or `off`")
}

func unsigned() []plugin.Step {
	return []plugin.Step{
		{Does: "sign no commit", Run: []string{"git", "config", "--global", "--unset-all", "commit.gpgsign"}},
	}
}
