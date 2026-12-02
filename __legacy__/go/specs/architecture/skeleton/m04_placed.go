package skeleton

import (
	"fmt"
	"io/fs"
	"slices"
)

var ruleM04 = Rule{ID: "M-04", Name: "everything that is replaced has a row", Protects: "nothing of the product is left without a home: every unit of the code set aside goes to a unit of the skeleton, or is deleted with its reason", Check: Tree.placed}

// value: every folder of what is replaced that has no row: a folder is placed by its own row, or by a row for every
// folder it holds; a file follows its folder.
func (t Tree) unplaced(p string) []string {
	if _, placed := t.Row(p); placed {
		return nil
	}
	var missing []string
	whole := true
	for _, entry := range t.entries(p) {
		if entry.IsDir() {
			child := p + "/" + entry.Name()
			found := t.unplaced(child)
			whole = whole && slices.Equal(found, []string{child})
			missing = append(missing, found...)
		}
	}
	if whole {
		return []string{p}
	}
	return missing
}

func (t Tree) placed() []string {
	var v []string
	for _, p := range t.unplaced(Legacy) {
		if _, err := fs.Stat(t.FS, p); err == nil {
			v = append(v, fmt.Sprintf("%s: %s has no row: it goes to a unit of the skeleton, or it is `%s` with its reason", Migration, p, Deleted))
		}
	}
	return v
}
