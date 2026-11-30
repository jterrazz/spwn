package skeleton

import (
	"fmt"
	"strings"
)

var ruleL11 = Rule{ID: "L-11", Name: "a presenter imports no call", Protects: "the command line is drawn apart from what it asks: a presenter is handed the documents of a contract, or the blocks of a page every face draws, and nothing else of a brick, and the generic UI knows no noun", Check: Tree.presented}

// invariant: the command line is drawn apart from what it asks. A presenter imports no call and no command: it is
// handed the documents of a contract, or a page of the kernel, the blocks every face draws, and nothing else of a
// brick or an extension. The generic UI imports nothing of this tree at all, and so knows no noun.
func (t Tree) presented() []string {
	var v []string
	face := t.face()
	for _, file := range t.files(face+"/presentation", isGo) {
		if t.proof(file) {
			continue
		}
		generic := strings.HasPrefix(file, face+"/presentation/ui/")
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			switch {
			case !isLocal:
			case generic:
				v = append(v, fmt.Sprintf("%s: imports %s: the generic UI of the command line knows no noun, and imports nothing of this tree", file, inside))
			case inside == kernel+"/call" || inside == kernel+"/command":
				v = append(v, fmt.Sprintf("%s: imports %s: a presenter imports no call; it is handed a document and answers what is drawn", file, inside))
			case strings.HasPrefix(inside+"/", face+"/"):
			case inside == pageBrick:
			case !strings.Contains("/"+inside+"/", "/contract/"):
				v = append(v, fmt.Sprintf("%s: imports %s: a presenter is handed the documents of a contract, and nothing else of a brick or an extension", file, inside))
			}
		}
	}
	return v
}
