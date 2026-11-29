package machinefile

import (
	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

// value: what a file a line writes is on the machine before the apply:
// not there, so apply creates it; there, so apply changes it; or not read,
// for a path this machine cannot read (another user's home).

type FileState string

const (
	FileNew    FileState = "new"
	FileExists FileState = "exists"
	FileUnread FileState = "unread"
)

func (FileState) Enum() []string {
	return []string{string(FileNew), string(FileExists), string(FileUnread)}
}

// value: one file a line's apply writes, as its package declares it, with
// what the machine holds of it now.

type FileWrite struct {
	catalog.FileWrite
	State FileState
	// value: the setting that writes it, where the line's app brings one:
	// its install applies that setting once the app is there.
	Setting string `json:",omitempty"`
}

// value: the words of a copy of the `spwn` skill a run writes at its end:
// it leaves one whose bytes are already its own.

const OnlyWhereItDiffers = "only where it differs"

func (w FileWrite) Words() []string {
	// value: one file a run writes, in the owner's words: its path, then
	// `new` or `exists`, then how much of it is written; a file not read
	// says no state.
	words := w.FileWrite.Words()
	switch w.State {
	case FileNew, FileExists:
		return append([]string{words[0], string(w.State)}, words[1:]...)
	case FileUnread:
	}
	return words
}

// invariant: a line names its files only when apply acts on it: a package
// kept, adopted or left writes nothing. Each file is the catalog's own
// answer for the step's method on the plan's system, unread until the
// machine is asked; a step whose method runs a script and declares no file
// says so instead, since nothing knows what it writes before it runs.
// invariant: an app's install applies each setting the app brings, so the
// line of an app names the files of those settings too, each under the
// setting that writes it.
func written(cat catalog.Catalog, sys catalog.System, l Line) Line {
	if !l.Acts() {
		return l
	}
	it, ok := cat.Package(l.Step.Package)
	if !ok {
		return l
	}
	for _, f := range it.Package.Files(l.Step.Spec, sys) {
		l.Writes = append(l.Writes, FileWrite{FileWrite: f, State: FileUnread})
	}
	if it.Package.Kind == catalog.KindApp {
		for _, brought := range it.Package.Then {
			setting, known := cat.Setting(brought)
			if !known {
				continue
			}
			for _, f := range setting.Files() {
				l.Writes = append(l.Writes, FileWrite{FileWrite: f, State: FileUnread, Setting: brought})
			}
		}
	}
	l.Undeclared = it.Package.Undeclared(catalog.Method(l.Step.Method), sys)
	return l
}

func (p Plan) Files(there func(path string) (string, bool, bool)) Plan {
	// value: the plan with each file its lines write read on the machine:
	// its path as the machine says it, new, or there already; unread where
	// the machine cannot read it.
	p.Lines = append([]Line(nil), p.Lines...)
	for i, l := range p.Lines {
		if len(l.Writes) == 0 {
			continue
		}
		writes := make([]FileWrite, len(l.Writes))
		for j, w := range l.Writes {
			shown, is, ok := there(w.Path)
			w.Path = shown
			if ok && is {
				w.State = FileExists
			} else if ok {
				w.State = FileNew
			}
			writes[j] = w
		}
		p.Lines[i].Writes = writes
	}
	return p
}
