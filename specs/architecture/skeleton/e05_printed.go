package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleE05 = Rule{ID: "E-05", Name: "a secret is never printed", Protects: "a value of the secret type is never formatted, logged or put in an error: it opens through its one door", Check: Tree.unprinted}

func (t Tree) unprinted() []string {
	return t.judged(analyzers.Printed, true)
}
