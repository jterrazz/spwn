package domain

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"slices"
	"strings"
)

// value: where skills are kept as the Library lays a kind, one file each, `skills/<name>.yaml`; what a skill's file
// ends with; and the word its file opens with.
const (
	Folder = "skills"
	Suffix = ".yaml"
	Word   = "skill"
	// value: the longest name a skill takes.
	Longest = 63
)

// value: the words under `skills` that are verbs, which no skill is named, so that a name is never read as one.
var Verbs = []string{"list", "show", "create", "delete"}

// invariant: a name a skill takes is read by its letters alone, before any file is opened: lowercase ASCII letters,
// digits and dashes, starting with a letter, at most Longest, and no verb. So no name holds a separator, a dot, a
// letter of another case or of another script, and a name is always one file of the skills.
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

// value: the file of a skill; a name is Named first.
func At(name string) string { return Folder + "/" + name + Suffix }

// value: the skill a file of the skills folder is named for: its name without Suffix, when it ends so and is not
// hidden.
func Of(file string) (string, bool) {
	name, found := strings.CutSuffix(file, Suffix)
	return name, found && !strings.HasPrefix(file, ".")
}

// value: what a skill's file holds: the word of its kind, as every file of the Library opens, its one sentence, the
// Library's summary, and what an agent does with it.
type Said struct {
	Kind         string `yaml:"kind"`
	Description  string `yaml:"summary"`
	Instructions string `yaml:"instructions,omitempty"`
}

// invariant: a file is a skill when it says so, `kind: skill`; a file of another kind is no skill.
func (s Said) Is() bool { return s.Kind == Word }

// value: what a new skill is made as: its kind, a line of purpose to replace, and the sections a skill answers.
func Blank() Said {
	return Said{Kind: Word, Description: "One line of what this skill does.", Instructions: "## When to use\n\nWhat makes an agent reach for this skill.\n\n## Steps\n\n1. The first step.\n"}
}

// value: an archive of no entry, which lands the skills folder alone where none is.
func Empty() []byte {
	var written bytes.Buffer
	zipped := gzip.NewWriter(&written)
	_ = tar.NewWriter(zipped).Close()
	_ = zipped.Close()
	return written.Bytes()
}
