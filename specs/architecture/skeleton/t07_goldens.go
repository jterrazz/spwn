package skeleton

import (
	"fmt"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleT07 = Rule{ID: "T-07", Name: "a golden is rewritten by its flag alone", Protects: "a golden changes in a commit that says so, from the commit that holds this rule on: the message holds a line `Goldens: rewritten with <the flag>`, so a golden is never edited by hand to make a test pass", Check: Tree.rewritten}

// value: one commit of the history a rule judges: its message and the files it changes, and whether the rule already
// existed in the tree the commit made.
type Commit struct {
	Message string
	Files   []string
	Ruled   bool
}

// value: the folders a golden lives in, and the kind of file that is one by its name.
var goldenFolders = []string{"reports", "goldens", "golden", "__expected__"}

// value: the line a commit carries when it rewrites a golden through its flag.
var rewrote = regexp.MustCompile(`(?mi)^goldens?: rewritten with \S`)

// invariant: the history is read from `git log --name-only --format=%x1e%H%x1f%B%x1f`: a commit opens at the record
// separator, its hash and its message run to the unit separators, and the files it changes follow, one a line. A rule
// cannot judge history written before it existed: a commit is judged only if its own tree already holds the rule, which
// `ruled` answers by the commit's hash.
func ParseHistory(log string, ruled func(hash string) bool) []Commit {
	var history []Commit
	for _, record := range strings.Split(log, "\x1e")[1:] {
		hash, rest, _ := strings.Cut(record, "\x1f")
		message, files, _ := strings.Cut(rest, "\x1f")
		history = append(history, Commit{Message: strings.TrimSpace(message), Ruled: ruled(hash), Files: slices.DeleteFunc(strings.Split(files, "\n"), func(file string) bool { return file == "" })})
	}
	return history
}

func golden(file string) bool {
	return path.Ext(file) == ".golden" || slices.ContainsFunc(strings.Split(path.Dir(file), "/"), func(part string) bool { return slices.Contains(goldenFolders, part) })
}

func (t Tree) rewritten() []string {
	var v []string
	for _, commit := range t.History {
		if !commit.Ruled || rewrote.MatchString(commit.Message) {
			continue
		}
		subject, _, _ := strings.Cut(commit.Message, "\n")
		for _, file := range commit.Files {
			if golden(file) {
				v = append(v, fmt.Sprintf("%s: a golden changed in the commit `%s`, whose message does not say it was rewritten with its flag: add the line `Goldens: rewritten with <the flag>`, or restore the golden", file, subject))
			}
		}
	}
	return v
}
