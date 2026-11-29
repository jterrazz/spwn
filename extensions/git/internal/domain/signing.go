package domain

import (
	"errors"

	"spwn.sh/core/extension"
)

// invariant: signing is on or off, and nothing else; each is the steps that make it so, which the core runs.
func Signing(value string) ([]extension.Step, error) {
	switch value {
	case "on":
		return []extension.Step{
			{Does: "sign with the machine's own key", Run: []string{"git", "config", "--global", "gpg.format", "ssh"}},
			{Does: "sign every commit", Run: []string{"git", "config", "--global", "commit.gpgsign", "true"}},
		}, nil
	case "off":
		return Unsigned(), nil
	}
	return nil, errors.New("it is `on` or `off`")
}

func Unsigned() []extension.Step {
	return []extension.Step{
		{Does: "sign no commit", Run: []string{"git", "config", "--global", "--unset-all", "commit.gpgsign"}},
	}
}
