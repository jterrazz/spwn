package skeleton

import (
	"fmt"
)

var ruleF01 = Rule{ID: "F-01", Name: "product code never imports test code", Protects: "what ships links nothing written for a proof: a path that holds a `specs` folder is imported by a `_test.go` file or from under a `specs` folder, and by nothing else; the mark is a place, so the folder of a unit named so is the unit and no mark", Check: Tree.unproved}

// invariant: an import of a path that holds a marked folder is made by a proof: a `_test.go` file, or a file that
// is itself under a marked folder. These laws are under the one of the root.
func (t Tree) unproved() []string {
	var v []string
	for _, file := range t.goFiles() {
		if t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			if inside, isLocal := local(imported); isLocal && t.tests(inside) {
				v = append(v, fmt.Sprintf("%s: imports %s: product code never imports test code; what is under a `%s` folder is imported by a `_test.go` file or from under a `%s` folder", file, inside, marker, marker))
			}
		}
	}
	return v
}
