package skeleton

import (
	"fmt"
	"path"
	"strings"
)

var ruleL18 = Rule{ID: "L-18", Name: "`--json` is the data, never the drawing", Protects: "the one output that is a contract is the document a call answered, written as it is: its adapter imports nothing that draws, and a drawing is never serialised", Check: Tree.data}

// invariant: `--json` is the data, never the drawing. The adapter that writes it is handed the document a call
// answered and imports nothing that draws; what draws is never serialised.
func (t Tree) data() []string {
	var v []string
	face := t.face()
	for _, file := range t.files(path.Join(face, dataAdapter), isGo) {
		if t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			if inside, isLocal := local(imported); isLocal && strings.HasPrefix(inside+"/", face+"/presentation/") {
				v = append(v, fmt.Sprintf("%s: imports %s: `--json` is the document a call answered, written as it is, and never a drawing of it", file, inside))
			}
		}
	}
	for _, file := range t.files(face+"/presentation", isGo) {
		if t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			if strings.HasPrefix(imported+"/", "encoding/") {
				v = append(v, fmt.Sprintf("%s: imports %s: a drawing is never serialised; `--json` is the data", file, imported))
			}
		}
	}
	return v
}
