package effect

import (
	"errors"
	"regexp"
)

// value: one thing to do, as a document: the words a person approves, and the command that is run once approved.
type Step struct {
	// value: the words a person approves before anything runs.
	Does string `json:"does"`
	// value: the command the core runs on the machine once approved, word by word.
	Run []string `json:"run"`
	// value: the step's claim to be an admin step, which runs as root. A claim alone grants nothing: it holds only
	// where the manifest of its plugin says `needs: sudo`, or where an extension runs through its handle a program it
	// names in `Admin`, and is refused everywhere else. A plan names each admin
	// step and its command before any step runs, and asks for the rights once.
	Root bool `json:"root,omitempty"`
}

// value: what a plugin of the store does that its document cannot say: the steps a value takes, and the steps that
// take it back. It answers steps and runs none; it holds no state, and is named after the setting it applies.
type Effect struct {
	// invariant: lowercase letters, digits and dashes, and the name of the setting it applies.
	Name string
	// invariant: one sentence.
	Summary string
	// value: the steps that bring a machine to a value; a value it does not take is refused in a sentence.
	Set func(value string) ([]Step, error)
	// invariant: never empty: the steps that take the setting back, whatever value it had.
	Undo []Step
	// value: every file its steps and its undo may change, each a path from the home of the user they run as, or
	// from the root when it opens with `/`. A file they change that is not here is refused by the proof of the
	// effect.
	Files []string
}

var named = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)

// invariant: an effect that can be held has a name, a way to set a value, and its taking back.
func (e Effect) Sound() error {
	switch {
	case !named.MatchString(e.Name):
		return errors.New("its name is not lowercase letters, digits and dashes")
	case e.Set == nil:
		return errors.New("it sets nothing")
	case len(e.Undo) == 0:
		return errors.New("it has no undo: every effect has its taking back")
	}
	for _, step := range e.Undo {
		if step.Does == "" || len(step.Run) == 0 {
			return errors.New("it undoes with a step that says or runs nothing")
		}
	}
	return nil
}
