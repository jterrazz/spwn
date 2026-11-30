package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleT02 = Rule{ID: "T-02", Name: "no proof reads the real clock", Protects: "time is handed to a proof, as the fake clock of its unit gives it: `time.Now`, `time.Sleep`, a timer and a ticker are never used", Check: Tree.clockless}

func (t Tree) clockless() []string {
	return t.judged(analyzers.Clock, false)
}
