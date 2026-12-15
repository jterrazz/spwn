package domain

import (
	"path"
	"slices"
	"strings"
)

// value: where workflows are kept as the Library lays a kind, one file each, `workflows/<name>.yaml`, and the word
// its file opens with.
const (
	Folder = "workflows"
	Suffix = ".yaml"
	Word   = "workflow"
	// value: the longest name a workflow takes.
	Longest = 63
	// value: what fires a run asked by hand.
	ByHand = "hand"
)

// value: the words under `workflows` that are verbs, which no workflow is named, so that a name is never read as one.
var Verbs = []string{"list", "show", "logs", "run", "stop"}

// invariant: a name a workflow takes is read by its letters alone, before any file is opened: lowercase ASCII letters,
// digits and dashes, starting with a letter, at most Longest, and no verb. So a name is always one file of the
// workflows.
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

func At(name string) string { return Folder + "/" + name + Suffix }

// value: the name a file of the workflows is listed by, and whether it is one: a file of the suffix that is not hidden.
func Of(file string) (string, bool) {
	name, found := strings.CutSuffix(file, Suffix)
	return name, found && !strings.HasPrefix(file, ".")
}

// value: what starts a workflow by itself: a clock, as a cron expression, or a folder of the project it watches.
type On struct {
	Clock string `yaml:"clock,omitempty"`
	Watch string `yaml:"watch,omitempty"`
}

// value: a workflow's file as it is written: its kind, the agent it starts, the machine that agent works on, what
// starts it, and the task it gives.
type Said struct {
	Kind    string `yaml:"kind"`
	Agent   string `yaml:"agent"`
	Machine string `yaml:"machine"`
	On      On     `yaml:"on"`
	Task    string `yaml:"task,omitempty"`
}

func (s Said) Is() bool { return s.Kind == Word }

// invariant: a workflow starts by one trigger, a clock or a watched folder, never both and never none; a watched
// folder is a clean path relative to the project that never climbs out of it, so a run never reads outside it.
func (s Said) Trigger() (string, bool) {
	switch {
	case s.On.Clock != "" && s.On.Watch != "", s.On.Clock == "" && s.On.Watch == "":
		return "", false
	case s.On.Clock != "":
		return "clock " + s.On.Clock, true
	}
	watched := s.On.Watch
	if path.IsAbs(watched) || path.Clean(watched) != watched || watched == ".." || strings.HasPrefix(watched, "../") {
		return "", false
	}
	return "watch " + watched, true
}
