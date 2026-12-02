package domain

import (
	"path"
	"strings"
)

// value: where a file of settings in the npm way says a tool keeps a folder: set is false when no line names the key;
// otherwise below is the clean path below the home of a value that opens with `~/`, and whole the clean path of a
// value that is whole, each the last line's. A value of neither form, relative or naming a variable, is neither.
type Place struct {
	Set   bool
	Below string
	Whole string
}

// invariant: a line sets a key when the words before its first `=`, spaces dropped, are the key; its value is what
// follows, spaces dropped, and the last such line wins. A value under `~/` that climbs out of the home, or names the
// home itself, is below nothing.
func Placed(settings []byte, key string) Place {
	value, set := "", false
	for line := range strings.SplitSeq(string(settings), "\n") {
		name, rest, found := strings.Cut(line, "=")
		if found && strings.TrimSpace(name) == key {
			value, set = strings.TrimSpace(rest), true
		}
	}
	place := Place{Set: set}
	switch {
	case !set || strings.Contains(value, "$"):
	case strings.HasPrefix(value, "~/"):
		below := path.Clean(value[2:])
		if below != "." && below != ".." && !strings.HasPrefix(below, "../") && !path.IsAbs(below) {
			place.Below = below
		}
	case path.IsAbs(value):
		place.Whole = path.Clean(value)
	}
	return place
}
