package domain

import (
	"slices"
	"strings"
)

// value: where a project keeps its teams, one file each, and what a team's file ends with.
const (
	Folder = "teams"
	Suffix = ".yaml"
	// value: the longest name a team takes.
	Longest = 63
)

// value: the words under `teams` that are verbs, which no team is named, so that a name is never read as one.
var Verbs = []string{"list", "show"}

// invariant: a name a team takes is read by its letters alone, before any file is opened: lowercase ASCII letters,
// digits and dashes, starting with a letter, at most Longest, and no verb. So a name is always one file of the
// project's teams.
func Named(name string) bool {
	if name == "" || len(name) > Longest || name[0] < 'a' || name[0] > 'z' || slices.Contains(Verbs, name) {
		return false
	}
	for _, letter := range []byte(name) {
		if (letter < 'a' || letter > 'z') && (letter < '0' || letter > '9') && letter != '-' {
			return false
		}
	}
	return true
}

// value: the file of a team below the project; a name is Named first.
func At(name string) string { return Folder + "/" + name + Suffix }

// value: the team a file of the teams folder is named for: its name without Suffix, when it ends so and is not hidden.
func Of(file string) (string, bool) {
	name, found := strings.CutSuffix(file, Suffix)
	return name, found && !strings.HasPrefix(file, ".")
}

// value: what a team's file holds: the word of its kind, as every file of the Library opens, the title it is shown
// by, its one sentence, the Library's summary, and its colour.
type Said struct {
	Kind        string `yaml:"kind"`
	Title       string `yaml:"title"`
	Description string `yaml:"summary"`
	Colour      string `yaml:"color"`
}

// value: the word a team's file opens with.
const Word = "team"

// invariant: a file is a team when it says so, `kind: team`; a file of another kind is no team.
func (s Said) Is() bool { return s.Kind == Word }
