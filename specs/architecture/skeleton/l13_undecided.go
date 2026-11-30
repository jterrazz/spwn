package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleL13 = Rule{ID: "L-13", Name: "a presenter decides nothing", Protects: "the three outputs of one document say the same thing: a presenter draws what it is handed in its order, and a sort, a count, a comparison or a time is the engine's to answer", Check: Tree.undecided}

var deciding = []string{"sort", "slices", "maps", "math", "time"}

var ordered = regexp.MustCompile(`<=|>=|<-|[<>]`)

// invariant: a presenter decides nothing: it draws the document it is handed in the order it is given, and an order,
// a count, a size, a test of emptiness, a comparison or a time is the engine's to give, so the three outputs of one
// document say the same.
func (t Tree) undecided() []string {
	var v []string
	for _, file := range t.codeOf(path.Join(t.face(), presenterHome)) {
		for _, imported := range t.imports(file) {
			if slices.Contains(deciding, imported) {
				v = append(v, fmt.Sprintf("%s: imports %s: a presenter decides nothing, and draws the document in the order it is given", file, imported))
			}
		}
		raw, _ := fs.ReadFile(t.FS, file)
		code := quoted.ReplaceAllString(string(raw), `""`)
		for _, counting := range []string{"len(", "cap("} {
			if strings.Contains(code, counting) {
				v = append(v, fmt.Sprintf("%s: says %s: a count is the engine to give; a presenter draws the document it is handed", file, counting))
			}
		}
		if emptiness.MatchString(code) {
			v = append(v, fmt.Sprintf("%s: ranges over a list to hold nothing of it: whether a list is empty is the engine to say; a presenter asks the document", file))
		}
		for _, operator := range ordered.FindAllString(code, -1) {
			if operator != "<-" {
				v = append(v, fmt.Sprintf("%s: compares with %s: a presenter decides nothing, and an order or a threshold is the engine to give", file, operator))
				break
			}
		}
	}
	return v
}
