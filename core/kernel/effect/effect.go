package effect

import (
	"errors"
	"regexp"
)

// value: one thing to do, as a document: the words a person approves, and the command that is run once approved.
type Step struct {
	Does string   `json:"does"`
	Run  []string `json:"run"`
}

// value: what a plugin of the store does that its document cannot say: the steps a value takes, and the steps that
// take it back. It answers steps and runs none; it holds no state, and is named after the setting it applies.
type Effect struct {
	Name    string
	Summary string
	Set     func(value string) ([]Step, error)
	Undo    []Step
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
