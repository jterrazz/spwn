package domain

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"slices"
	"strings"
)

// value: where a project keeps its skills, one file each, and what a skill's file ends with.
const (
	Folder = "skills"
	Suffix = ".md"
	// value: the longest name a skill takes.
	Longest = 63
)

// value: the words under `skills` that are verbs, which no skill is named, so that a name is never read as one.
var Verbs = []string{"list", "show", "create", "delete"}

// invariant: a name a skill takes is read by its letters alone, before any file is opened: lowercase ASCII letters,
// digits and dashes, starting with a letter, at most Longest, and no verb. So no name holds a separator, a dot, a
// letter of another case or of another script, and a name is always one file of the project's skills.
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

// value: the file of a skill below the project; a name is Named first.
func At(name string) string { return Folder + "/" + name + Suffix }

// value: the skill a file of the skills folder is named for: its name without Suffix, when it ends so and is neither
// hidden nor a README.
func Of(file string) (string, bool) {
	name, found := strings.CutSuffix(file, Suffix)
	if !found || strings.HasPrefix(file, ".") || strings.EqualFold(file, "README.md") {
		return "", false
	}
	return name, true
}

// value: the lines of the front matter a file opens with; none when it opens with none, or never closes it.
func front(text string) ([]string, bool) {
	lines := strings.Split(strings.TrimLeft(text, "\n\t "), "\n")
	if len(lines) == 0 || strings.TrimSpace(lines[0]) != "---" {
		return nil, false
	}
	for i, line := range lines[1:] {
		if strings.TrimSpace(line) == "---" {
			return lines[1 : i+1], true
		}
	}
	return nil, false
}

func field(lines []string, key string) string {
	for _, line := range lines {
		if value, found := strings.CutPrefix(line, key+":"); found {
			return strings.Trim(strings.TrimSpace(value), `"'`)
		}
	}
	return ""
}

// invariant: a file is a skill when its front matter, at its top and closed, names it; prose with none is no skill.
func Is(text string) bool {
	lines, found := front(text)
	return found && field(lines, "name") != ""
}

// value: the one line of purpose the front matter of a skill says; empty when it says none.
func Describe(text string) string {
	lines, _ := front(text)
	return field(lines, "description")
}

// value: the file a new skill is made as: its front matter, then the sections a skill answers.
func Template(name string) string {
	return "---\nname: " + name + "\ndescription: One line of what this skill does.\n---\n\n# " + name + `

## When to use

What makes an agent reach for this skill.

## Steps

1. The first step.
`
}

// value: an archive of no entry, which lands the skills folder alone where none is.
func Empty() []byte {
	var written bytes.Buffer
	zipped := gzip.NewWriter(&written)
	_ = tar.NewWriter(zipped).Close()
	_ = zipped.Close()
	return written.Bytes()
}
