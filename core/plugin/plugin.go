package plugin

import (
	"errors"
	"fmt"
	"regexp"

	"spwn.sh/core/kernel/step"
)

// value: the number of the exported surface of this API, which rises each time that surface changes. No document
// carries it: a manifest says its kind, and is read by the one description, `Document`.
const API = 6

// value: one thing to do on a machine, as a document: the words a person approves, the command the core runs, and the
// files it may change. It is built by `Writes` alone: a step of an effect always says its writes.
type Step = step.Step

// value: a step that changes the files named, each a path from the home of the user it runs as, or from the root when
// it opens with `/`; none named is a step that changes no file.
func Writes(does string, run []string, files ...string) Step {
	return step.Writes(does, run, files...)
}

// value: what a plugin of the store does that its document cannot say: the steps a value takes, and the steps that
// take it back. It answers steps and runs none; it holds no state, and is named after the setting it applies. The
// files it may change are those its steps say, and the proof of the effect refuses one that changes any other.
type Effect struct {
	// invariant: lowercase letters, digits and dashes, and the name of the setting it applies.
	Name string
	// invariant: one sentence.
	Summary string
	// value: the steps that bring a machine to a value; a value it does not take is refused in a sentence.
	Set func(value string) ([]Step, error)
	// invariant: never empty: the steps that take the setting back, whatever value it had.
	Undo []Step
}

var named = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)

// invariant: an effect that can be held has a name, a way to set a value, and its taking back, each step of which says
// what it does, runs a command and says the files it may change.
func (e Effect) Sound() error {
	switch {
	case !named.MatchString(e.Name):
		return errors.New("its name is not lowercase letters, digits and dashes")
	case e.Set == nil:
		return errors.New("it sets nothing")
	case len(e.Undo) == 0:
		return errors.New("it has no undo: every effect has its taking back")
	}
	for i, given := range e.Undo {
		if err := Said(given); err != nil {
			return fmt.Errorf("its undo, step %d: %w", i+1, err)
		}
	}
	return nil
}

// invariant: a step of an effect is sound and says its writes: the writes of a step an effect cannot say are refused,
// since the proof of the effect could not hold it to them.
func Said(given Step) error {
	if err := given.Sound(); err != nil {
		return err
	}
	if why, unknown := given.Unknown(); unknown {
		return errors.New("it cannot say what it writes (" + why + "), and a step of an effect says every file it changes")
	}
	return nil
}
