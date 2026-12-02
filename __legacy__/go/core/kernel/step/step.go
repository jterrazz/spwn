package step

import (
	"errors"
	"slices"
)

// value: one thing to do on a machine, as a document: the words a person approves, the command that is run once
// approved, and the files it may change. It is built by `Writes` or `WritesUnknown` and by nothing else: no field
// of it is open, so a step that says nothing of its writes cannot be written.
type Step struct {
	does    string
	run     []string
	root    bool
	files   []string
	unknown string
}

// value: a step whose writes are said: every file the command may change, each a path from the home of the user it
// runs as, or from the root when it opens with `/`. None named is a step that changes no file.
func Writes(does string, run []string, files ...string) Step {
	return Step{does: does, run: slices.Clone(run), files: append([]string{}, files...)}
}

// value: a step whose writes cannot be said, with the reason why, which a plan shows and asks about on its own.
func WritesUnknown(does string, run []string, why string) Step {
	return Step{does: does, run: slices.Clone(run), unknown: why}
}

// value: the same step, claiming to be an admin step, which runs as root. A claim alone grants nothing: it holds only
// where the manifest of its plugin says `needs: sudo`, or in a plan an extension declares in `Admin`, which the engine
// alone runs, and is refused everywhere else. A plan names each admin step and
// its command before any step runs, and asks for the rights once.
func (s Step) AsRoot() Step {
	s.root = true
	return s
}

// value: the words a person approves before anything runs.
func (s Step) Does() string { return s.does }

// value: the command the core runs on the machine once approved, word by word.
func (s Step) Run() []string { return slices.Clone(s.run) }

// value: whether the step claims to run as root.
func (s Step) Root() bool { return s.root }

// value: the files the step may change, as it said them; none for a step whose writes cannot be said.
func (s Step) Files() []string { return slices.Clone(s.files) }

// value: why the writes of the step cannot be said, and whether they cannot.
func (s Step) Unknown() (string, bool) { return s.unknown, s.unknown != "" }

// invariant: a step that can be run says what it does, runs a command, and, when its writes cannot be said, says
// why. A step built by neither constructor says nothing, and is refused.
func (s Step) Sound() error {
	switch {
	case s.does == "" || len(s.run) == 0:
		return errors.New("it says or runs nothing")
	case s.unknown == "" && s.files == nil:
		return errors.New("it was built by neither Writes nor WritesUnknown")
	}
	return nil
}
