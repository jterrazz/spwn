package skeleton

import (
	"fmt"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleL14 = Rule{ID: "L-14", Name: "every call of the core is drawn, or waits", Protects: "each call a brick of the core declares has its presenter, or one line of a list that only shrinks, never both, and the list names only calls that exist; a page and every call of an extension are drawn by the one generic presenter", Check: Tree.drawn}

const presenterTable = "presenters.go"

const pendingDrawn = "pending.txt"

var tableKey = regexp.MustCompile(`(?m)^\s*"([a-z][a-z-]*\.[a-z][a-z-]*)":`)

// invariant: once the command line draws, every call of the core is drawn by its presenter or waits on one line of
// the pending list, never both, and the list names no call the core does not declare, so it only shrinks. A page of
// blocks, and every call of an extension, is drawn by the generic presenter and needs neither.
func (t Tree) drawn() []string {
	var v []string
	home := path.Join(t.face(), presenterHome)
	if len(t.codeOf(home)) == 0 {
		return nil
	}
	raw, _ := fs.ReadFile(t.FS, path.Join(home, presenterTable))
	var table []string
	for _, key := range tableKey.FindAllStringSubmatch(string(raw), -1) {
		table = append(table, key[1])
	}
	listed, _ := fs.ReadFile(t.FS, path.Join(home, pendingDrawn))
	var pending []string
	for _, line := range strings.Split(string(listed), "\n") {
		if line = strings.TrimSpace(line); line != "" {
			pending = append(pending, line)
		}
	}
	calls := t.declaredCalls()
	for _, name := range slices.Sorted(maps.Keys(calls)) {
		inTable, waits := slices.Contains(table, name), slices.Contains(pending, name)
		switch {
		case inTable && waits:
			v = append(v, fmt.Sprintf("%s: %s is pending, and %s draws it: the pending list only shrinks", home, name, presenterTable))
		case !inTable && !waits:
			v = append(v, fmt.Sprintf("%s: %s is drawn by no presenter and waits on no line of %s", home, name, pendingDrawn))
		}
	}
	for _, name := range slices.Concat(table, pending) {
		if _, declared := calls[name]; !declared {
			v = append(v, fmt.Sprintf("%s: %s is no call of the core", home, name))
		}
	}
	return v
}
