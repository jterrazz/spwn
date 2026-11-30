package domain

import (
	"path"
	"regexp"
	"strings"

	"spwn.sh/primitives/library/contract"
)

// value: the source that ships with the program, and the word the owner's own files are listed under.
const (
	Shipped = "spwn"
	Yours   = "yours"
)

var (
	base   = regexp.MustCompile(`^[a-z0-9][a-z0-9.-]{0,62}$`)
	source = regexp.MustCompile(`^[a-z][a-z0-9-]{0,62}$`)
)

// value: a name of the Library as it is written: a bare name is a file of the owner, `@spwn/<name>` one that ships
// with the program, `@<source>/<name>` one of a shared source he follows. Source is empty for a file of his.
type Name struct {
	Source string
	Base   string
}

// invariant: a name says its source, and nothing else picks one: there is no order between the sources, so a bare
// name is never read as a shipped file, and `@yours/x` is no name.
func Named(written string) (Name, error) {
	if after, isSourced := strings.CutPrefix(written, "@"); isSourced {
		from, name, cut := strings.Cut(after, "/")
		if !cut || !source.MatchString(from) || from == Yours || !base.MatchString(name) || strings.Contains(name, "..") {
			return Name{}, contract.BadName.Of(written)
		}
		return Name{Source: from, Base: name}, nil
	}
	if !base.MatchString(written) || strings.Contains(written, "..") {
		return Name{}, contract.BadName.Of(written)
	}
	return Name{Base: written}, nil
}

func (n Name) IsYours() bool { return n.Source == "" }

func (n Name) String() string {
	if n.IsYours() {
		return n.Base
	}
	return "@" + n.Source + "/" + n.Base
}

// value: the source a name is listed under: `yours`, `spwn`, or the shared source's name.
func (n Name) Listed() string {
	if n.IsYours() {
		return Yours
	}
	return n.Source
}

// invariant: a shared source is named like a file's base, and never with the word of a source the program already
// has.
func SourceNamed(written string) (string, error) {
	if !source.MatchString(written) {
		return "", contract.BadName.Of(written)
	}
	if written == Shipped || written == Yours {
		return "", contract.Reserved.Of(written)
	}
	return written, nil
}

// invariant: the folder of a shared source is a path inside its repository, written as such: never absolute, never
// climbing, its root when empty.
func Inside(written string) (string, error) {
	if strings.HasPrefix(written, "/") || strings.Contains(written, "..") {
		return "", contract.Invalid.Of(written + ": the folder is a path inside the repository")
	}
	return path.Clean("/" + strings.TrimSpace(written))[1:], nil
}

// value: whether a name, without its source, is lowercase letters, digits, dots and dashes, and climbs no folder.
func IsBase(written string) bool {
	return base.MatchString(written) && !strings.Contains(written, "..")
}
