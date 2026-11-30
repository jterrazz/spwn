package domain

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"path"
	"slices"
	"strconv"
	"strings"
)

// value: where sandboxes are kept as the Library lays a kind, one file each, `sandboxes/<name>.yaml`; what a
// sandbox's file ends with; and the word its file opens with.
const (
	Folder = "sandboxes"
	Suffix = ".yaml"
	Word   = "sandbox"
	// value: the longest name a sandbox takes.
	Longest = 63
	// value: how many events are read from the end of a sandbox's log when no count is said.
	LastLines = 50
)

// value: the words under `sandboxes` that are verbs, which no sandbox is named, so that a name is never read as one.
var Verbs = []string{"list", "show", "create", "enter", "logs", "edit", "delete"}

// invariant: a name a sandbox takes is read by its letters alone, before any file is opened: lowercase ASCII letters,
// digits and dashes, starting with a letter, at most Longest, and no verb. So no name holds a separator, a dot, a
// letter of another case or of another script, and a name is always one file of the sandboxes.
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

// value: the file of a sandbox; a name is Named first.
func At(name string) string { return Folder + "/" + name + Suffix }

// value: the sandbox a file of the sandboxes folder is named for: its name without Suffix, when it ends so and is not
// hidden.
func Of(file string) (string, bool) {
	name, found := strings.CutSuffix(file, Suffix)
	return name, found && !strings.HasPrefix(file, ".")
}

// value: a folder a sandbox shares, as its file keeps it.
type Workspace struct {
	Name     string `yaml:"name"`
	Path     string `yaml:"path"`
	ReadOnly bool   `yaml:"read-only,omitempty"`
}

// value: what a sandbox's file holds: the word of its kind, as every file of the Library opens, its agents, the first
// of which leads, and the folders of the machine it shares.
type Said struct {
	Kind       string      `yaml:"kind"`
	Agents     []string    `yaml:"agents,omitempty"`
	Workspaces []Workspace `yaml:"workspaces,omitempty"`
}

// invariant: a file is a sandbox when it says so, `kind: sandbox`; a file of another kind is no sandbox.
func (s Said) Is() bool { return s.Kind == Word }

// value: the agent that leads a sandbox: its first, none for a sandbox with no agent.
func (s Said) Lead() string {
	if len(s.Agents) == 0 {
		return ""
	}
	return s.Agents[0]
}

// invariant: a list given as one value is its comma separated parts, each trimmed, none empty; an empty value is
// no part.
func Parts(raw string) []string {
	parts := []string{}
	for _, part := range strings.Split(raw, ",") {
		if part = strings.TrimSpace(part); part != "" {
			parts = append(parts, part)
		}
	}
	return parts
}

// invariant: a shared folder is written `path`, `name=path` or `name=path:ro`; its path is absolute and clean, so it
// names one folder of the machine and never climbs; its name, given or taken from the path's last part, is one a
// sandbox takes, or `workspace-<n>` when the last part is none.
func Shared(raw string, n int) (Workspace, bool) {
	held, readOnly := strings.CutSuffix(raw, ":ro")
	name, folder, named := strings.Cut(held, "=")
	if !named {
		name, folder = "", held
	}
	if folder == "" || !path.IsAbs(folder) || path.Clean(folder) != folder || strings.ContainsAny(folder, ":=") {
		return Workspace{}, false
	}
	switch {
	case named && !Named(name):
		return Workspace{}, false
	case !named && Named(path.Base(folder)):
		name = path.Base(folder)
	case !named:
		name = "workspace-" + strconv.Itoa(n)
	}
	return Workspace{Name: name, Path: folder, ReadOnly: readOnly}, true
}

// invariant: the last count events, every one for 0, in their order; a count is a whole number from 0, and none
// said is LastLines.
func Lines(raw string) (int, bool) {
	if raw == "" {
		return LastLines, true
	}
	n, err := strconv.Atoi(raw)
	return n, err == nil && n >= 0
}

// value: an archive of no entry, which lands the sandboxes folder alone where none is.
func Empty() []byte {
	var written bytes.Buffer
	zipped := gzip.NewWriter(&written)
	_ = tar.NewWriter(zipped).Close()
	_ = zipped.Close()
	return written.Bytes()
}
