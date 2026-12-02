package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleT04 = Rule{ID: "T-04", Name: "no proof retries and none tolerates", Protects: "a proof states the exact answer once: no loop around an assertion, no `Eventually`, no delta, no `strings.Contains` on a stream that is a golden", Check: Tree.exact}

func (t Tree) exact() []string {
	return t.judged(analyzers.Tolerance, false)
}
