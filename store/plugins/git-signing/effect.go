package gitsigning

import (
	"errors"
	"path"

	"spwn.sh/core/plugin"
)

// value: the file of its own the keys of signing are written to, a path from the home, read by git through one
// `path` of a section of spwn's own in the global configuration.
const own = ".config/git/spwn-signing"

// value: the key that reads that file: the `path` of a conditional include whose condition holds in every repository.
// No user section has its name, so git opens it at the end of the global configuration, after the user's own keys,
// where an `include.path` added would land in the user's own `[include]`, ahead of them, as git 2.43 did on a bench run
// of 2026-11-30.
const reads = "includeIf.gitdir:/.path"

// invariant: signing is on or off, and nothing else; each is the steps that make it so, which the core runs. Its keys
// are written to a file of its own, read through a section of its own after the user's, so a key the user already had
// is never read, saved or deleted: the undo takes back the section and the file, whatever value was set. Git writes no
// file in a folder that is not there, so the folder is made first; the undo leaves it, since it may be the user's.
func Effect() plugin.Effect {
	return plugin.Effect{
		Name:    "git-signing",
		Summary: "Whether the machine signs its commits, with its own key.",
		Set:     signing,
		Undo: []plugin.Step{
			{Does: "stop reading the signing spwn wrote", Run: []string{"git", "config", "--global", "--fixed-value", "--unset-all", reads, own}},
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
		{Does: "make the folder the signing is written in", Run: []string{"mkdir", "-p", path.Dir(own)}},
		{Does: "sign with the machine's own key", Run: []string{"git", "config", "--file", own, "gpg.format", "ssh"}},
		{Does: does, Run: []string{"git", "config", "--file", own, "commit.gpgsign", sign}},
		{Does: "read the signing after the user's own keys", Run: []string{"git", "config", "--global", "--add", reads, own}},
	}, nil
}
