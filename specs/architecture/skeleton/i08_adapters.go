package skeleton

import (
	"fmt"
	"strings"
)

var ruleI08 = Rule{ID: "I-08", Name: "only the composition root names an adapter", Protects: "a technology is swapped in one file", Check: Tree.adapters}

const compositionLayer = 4

func (t Tree) adapters() []string {
	var v []string
	t.eachImport(func(file string, layer int, dir, _, within string, own bool) {
		proof := layer == specsLayer || strings.HasSuffix(file, "_test.go")
		switch {
		case !own || adapter(within) == "" || adapter(within) == adapter(dir):
		case layer == infrastructureLayer:
			v = append(v, fmt.Sprintf("%s: imports %s: an adapter never imports another", file, within))
		case layer != compositionLayer && !proof:
			v = append(v, fmt.Sprintf("%s: imports %s: only the composition root names an adapter", file, within))
		}
	})
	return v
}

// value: the adapter a folder of the infrastructure layer belongs to.
func adapter(dir string) string {
	inside, found := strings.CutPrefix(dir, "internal/infrastructure/")
	if !found {
		return ""
	}
	name, _, _ := strings.Cut(inside, "/")
	return name
}
