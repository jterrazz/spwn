package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleT06 = Rule{ID: "T-06", Name: "no test depends on another", Protects: "a test builds its own state: it writes no variable of its package, and `TestMain` only runs the tests", Check: Tree.unordered}

func (t Tree) unordered() []string {
	return t.judged(analyzers.Ordered, false)
}
