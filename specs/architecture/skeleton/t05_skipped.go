package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleT05 = Rule{ID: "T-05", Name: "no test is skipped", Protects: "a test runs or is deleted: no `t.Skip`, and no build constraint that hides a test", Check: Tree.unskipped}

func (t Tree) unskipped() []string {
	return t.judged(analyzers.Skipped, false)
}
