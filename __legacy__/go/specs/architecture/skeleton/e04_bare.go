package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleE04 = Rule{ID: "E-04", Name: "no bare error crosses a contract", Protects: "an error that leaves the contract or the application of a unit is one of its modes, with a code and a repair, never `errors.New` or `fmt.Errorf`", Check: Tree.unbare}

func (t Tree) unbare() []string {
	return t.judged(analyzers.Bare, false)
}
