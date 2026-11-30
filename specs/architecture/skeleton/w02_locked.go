package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleW02 = Rule{ID: "W-02", Name: "a lock is released by defer", Protects: "the statement after `Lock` defers its `Unlock`, so a panic under the lock leaves it free", Check: Tree.deferred}

func (t Tree) deferred() []string {
	return t.judged(analyzers.Locked, false)
}
