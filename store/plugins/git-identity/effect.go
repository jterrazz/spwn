package gitidentity

import (
	"errors"
	"net/mail"
	"path"
	"strings"

	"spwn.sh/core/plugin"
)

// value: the file of its own the identity is written to, a path from the home, where each step runs.
const own = ".config/git/spwn-identity"

// value: that file as the global configuration names it, from the home whatever folder the configuration is in.
const named = "~/" + own

// value: the key that reads that file: the `path` of a conditional include whose condition holds in every repository,
// opened at the end of the global configuration, after every key of the user's own and every file his includes name.
const reads = "includeIf.gitdir:/.path"

// value: the global configuration of git, from the home.
const global = ".gitconfig"

// invariant: the identity is a name and an address, `Name <address>`, written to a file of its own that git reads
// after the user's keys and his includes: a key of his, in his file or in one he includes for some repositories, is
// never read, written, saved or unset, and the undo takes back the section and the file whatever value was set. Each
// step says the key it writes and never its value.
func Effect() plugin.Effect {
	return plugin.Effect{
		Name:    "git-identity",
		Summary: "The name and the address the machine's commits are written by.",
		Set:     identity,
		Undo: []plugin.Step{
			plugin.Writes("stop reading the identity spwn wrote", []string{"git", "config", "--global", "--fixed-value", "--unset-all", reads, named}, global),
			plugin.Writes("remove the file of the identity spwn wrote", []string{"rm", "-f", own}, own),
		},
	}
}

func identity(value string) ([]plugin.Step, error) {
	name, address, err := parsed(value)
	if err != nil {
		return nil, err
	}
	return []plugin.Step{
		plugin.Writes("make the folder the identity is written in", []string{"mkdir", "-p", path.Dir(own)}),
		plugin.Writes("write user.name", []string{"git", "config", "--file", own, "user.name", name}, own),
		plugin.Writes("write user.email", []string{"git", "config", "--file", own, "user.email", address}, own),
		plugin.Writes("read the identity after the user's own keys", []string{"git", "config", "--global", "--add", reads, named}, global),
	}, nil
}

// invariant: a value is one line, a name, then an address in angle brackets; a value that is not is refused in a
// sentence that never repeats it.
func parsed(value string) (string, string, error) {
	if strings.ContainsAny(value, "\n\r\x00") {
		return "", "", errors.New("it is more than one line: `Name <address>`")
	}
	read, err := mail.ParseAddress(value)
	if err != nil || strings.TrimSpace(read.Name) == "" || !strings.HasSuffix(strings.TrimSpace(value), ">") {
		return "", "", errors.New("it is no identity: a name, then an address in angle brackets, `Name <address>`")
	}
	return strings.TrimSpace(read.Name), read.Address, nil
}
