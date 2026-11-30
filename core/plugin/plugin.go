package plugin

import (
	"errors"
	"fmt"
	"path"
	"regexp"
	"slices"
	"strings"

	"spwn.sh/core/kernel/step"
)

// value: the number of the exported surface of this API, which rises each time that surface changes. No document
// carries it: a manifest says its kind, and is read by the one description, `Document`.
const API = 7

// value: one thing to do on a machine, as a document: the words a person approves, the command the core runs, and the
// files it may change. It is built by `Writes` alone: a step of an effect always says its writes.
type Step = step.Step

// value: a step that changes the files named, each a path from the home of the user it runs as, or from the root when
// it opens with `/`; none named is a step that changes no file.
func Writes(does string, run []string, files ...string) Step {
	return step.Writes(does, run, files...)
}

// value: what a plugin of the store does that its document cannot say: the steps a value takes, and the steps that
// take it back; or, for a setting that is lines of a file, the marked blocks a value keeps there. It answers steps and
// blocks and runs none; it holds no state, and is named after the setting it applies. The files it may change are
// those its steps say, and the proof of the effect refuses one that changes any other.
type Effect struct {
	// invariant: lowercase letters, digits and dashes, and the name of the setting it applies.
	Name string
	// invariant: one sentence.
	Summary string
	// value: the steps that bring a machine to a value; a value it does not take is refused in a sentence.
	Set func(value string) ([]Step, error)
	// invariant: never empty beside Set: the steps that take the setting back, whatever value it had.
	Undo []Step
	// value: the blocks a value keeps in files of the home, written by the core through the door of the files and
	// taken back by it; a value it does not take is refused in a sentence. An effect has Set or Blocks, never both.
	Blocks func(value string) ([]Block, error)
}

// value: one marked block a value keeps in a file of the home of the user its machine runs as: the file, a clean path
// from the home; the mode a file the core makes takes; how a line of that file opens a comment; and its lines. The
// core writes the lines between two markers of its own and nothing outside them.
type Block struct {
	File    string
	Mode    uint32
	Comment string
	Lines   []string
}

var named = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)

// value: the folders of the home Spwn keeps its own files in, where no setting writes.
var own = []string{".spwn", ".config/spwn-next", ".local/state/spwn-next", ".local/share/spwn-next"}

// invariant: a block lands in a file of the home, by a clean path that never climbs nor starts at the root, outside
// the folders Spwn keeps its own files in; a file the core makes is closed to every other user, and the block holds
// at least a line, none of which is a line end.
func (b Block) Sound() error {
	switch {
	case b.File == "" || path.IsAbs(b.File) || path.Clean(b.File) != b.File || b.File == ".." || strings.HasPrefix(b.File, "../"):
		return fmt.Errorf("its file %q is no clean path from the home", b.File)
	case slices.ContainsFunc(own, func(folder string) bool { return b.File == folder || strings.HasPrefix(b.File, folder+"/") }):
		return fmt.Errorf("its file %s is in a folder Spwn keeps its own files in", b.File)
	case b.Mode&0o077 != 0 || b.Mode&0o600 != 0o600 || b.Mode > 0o777:
		return fmt.Errorf("its file %s takes the mode %o, and a file a setting makes is its user's to read and write alone", b.File, b.Mode)
	case b.Comment == "":
		return fmt.Errorf("its file %s has no comment to mark a block with", b.File)
	case len(b.Lines) == 0:
		return fmt.Errorf("its block in %s holds no line", b.File)
	case slices.ContainsFunc(b.Lines, func(line string) bool { return strings.ContainsAny(line, "\n\r") }):
		return fmt.Errorf("a line of its block in %s holds a line end", b.File)
	}
	return nil
}

// invariant: an effect that can be held has a name, and either a way to set a value and its taking back, each step of
// which says what it does, runs a command and says the files it may change, or the blocks a value keeps.
func (e Effect) Sound() error {
	switch {
	case !named.MatchString(e.Name):
		return errors.New("its name is not lowercase letters, digits and dashes")
	case e.Set != nil && e.Blocks != nil:
		return errors.New("it sets by steps and by blocks: an effect is one or the other")
	case e.Blocks != nil && len(e.Undo) > 0:
		return errors.New("it takes blocks back by steps: the core takes back the blocks it wrote")
	case e.Blocks != nil:
		return nil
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
