package settings

import (
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/secret"
)

type Report struct {
	Package catalog.Setting
	State   catalog.State
	Detail  string
	Applies bool
}

type Change struct {
	Package string
	Verb    string
	Result  catalog.State
	Before  []KeyValue
	After   []KeyValue
	Steps   []ChangeStep
}

type KeyValue struct{ Key, Value string }

func Answered(changes []Change) []Change {
	// invariant: a change leaves its call as an answer, screened once and
	// only here: each step's detail (a tool's words, its argv) and each value
	// read before and after, word by word, before any surface or another Mac
	// reads it.
	if changes == nil {
		return nil
	}
	out := make([]Change, len(changes))
	for i, c := range changes {
		c.Before, c.After = keptValues(c.Before), keptValues(c.After)
		if c.Steps != nil {
			steps := make([]ChangeStep, len(c.Steps))
			for j, st := range c.Steps {
				st.Detail = secret.Kept(st.Detail)
				steps[j] = st
			}
			c.Steps = steps
		}
		out[i] = c
	}
	return out
}

func (o Observation) Answered() Observation {
	// invariant: what a setting reads now leaves its call as an answer
	// screened, as a change does: its file's diff and each value before and
	// after, word by word.
	o.Diff = secret.Kept(o.Diff)
	o.Before, o.After = keptValues(o.Before), keptValues(o.After)
	return o
}

func keptValues(in []KeyValue) []KeyValue {
	if in == nil {
		return nil
	}
	out := make([]KeyValue, len(in))
	for i, kv := range in {
		out[i] = KeyValue{Key: kv.Key, Value: secret.Kept(kv.Value)}
	}
	return out
}

type ChangeStep struct {
	Label  string
	State  catalog.State
	Detail string
}

type Write struct {
	// value: by whose word an Applier writes. The zero value is every
	// write nobody asked for by the setting's name (an app's then, a
	// Machinefile's line, init, a move): a whole file that is there and
	// not Machines' own is left. Replace is the owner's word for this one
	// setting by its name, station settings apply <name>, the only write
	// that goes over such a file.

	Replace bool
	// value: what Machines recorded when it last applied the setting; a
	// file that still reads so is Machines' own, and written again.
	Last *Applied
}

const StepLeft = "left" // value: the label of the one step of a write that left the owner's file

func LeftStep(files []string, setting string) ChangeStep {
	return ChangeStep{Label: StepLeft, State: catalog.StateDegraded, Detail: NotReplaced(files, setting)}
}

func (c Change) Left() bool {
	// value: the write left a file of the owner's, and wrote nothing.
	return len(c.Steps) == 1 && c.Steps[0].Label == StepLeft
}

func Sets(it catalog.Setting) []KeyValue {
	// value: the values station sets for a setting that writes no file.
	out := make([]KeyValue, len(it.Sets))
	for i, v := range it.Sets {
		out[i] = KeyValue{Key: v.Key, Value: v.Value}
	}
	return out
}
