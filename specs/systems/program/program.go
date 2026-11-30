package program

import (
	"maps"
	"path"
	"strings"
)

// value: what a system holds that a program reads and writes: its files, each by its absolute path, the folders made
// that hold no file, and the home of the one user a machine has. Two programs meet here and nowhere else.
type State struct {
	Home    string
	Files   map[string]string
	Folders map[string]bool
}

// value: the state, with files and folders of its own, so that what one run writes is never seen by the state it
// started from.
func (s State) Clone() State {
	return State{Home: s.Home, Files: maps.Clone(s.Files), Folders: maps.Clone(s.Folders)}
}

// invariant: a folder is there when it is the home or holds it, when it was made, or when a file is under it.
func (s State) Holds(folder string) bool {
	folder = path.Clean(folder)
	if folder == s.Home || strings.HasPrefix(s.Home+"/", folder+"/") || folder == "/" || s.Folders[folder] {
		return true
	}
	for file := range s.Files {
		if strings.HasPrefix(file, folder+"/") {
			return true
		}
	}
	return false
}

// value: what a program answers to one run: its streams, byte for byte, and its exit status. Unproven is the answer of
// a claim to a run of its shape that no case has said, from a state no case laid: the run is then an error, never a
// guess.
type Answer struct {
	Stdout   string
	Stderr   string
	Exit     int
	Unproven bool
}

// value: one shape of a run a model answers, written as a person types it, a word in angle brackets standing for any
// word that is no option; and what the program answers to it, from the words it was given.
type Claim struct {
	Shape  string
	Answer func(state State, words map[string]string, stdin string) (Answer, State)
}

// value: one program, as a function of the state: the shapes of the runs it answers, what it reads of a state, which
// is what an undo is held to, nil for a program that reads nothing, and the variables a case of it sets beside the
// home, each pointing under the working directory, for a program that finds its files by a variable of its own.
type Model struct {
	Program string
	Claims  []Claim
	Observe func(state State) []string
	Env     []string
}

// value: the shape a run takes, said with the program first, as a case and a failure name it.
func (c Claim) Name(program string) string {
	return program + " " + c.Shape
}

// invariant: a run matches a shape word for word: a literal is the same word, a word in angle brackets is any word
// that does not open with a dash, and the counts are equal.
func (c Claim) Match(args []string) (map[string]string, bool) {
	shape := strings.Fields(c.Shape)
	if len(shape) != len(args) {
		return nil, false
	}
	words := map[string]string{}
	for i, part := range shape {
		switch {
		case strings.HasPrefix(part, "<") && strings.HasSuffix(part, ">"):
			if strings.HasPrefix(args[i], "-") {
				return nil, false
			}
			words[strings.Trim(part, "<>")] = args[i]
		case part != args[i]:
			return nil, false
		}
	}
	return words, true
}
