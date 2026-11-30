package skeleton

var ruleS10 = Rule{ID: "S-10", Name: "a proof names what its document owes", Protects: "a key that leaves a description takes its cases and its pending lines with it, in the same change", Check: Tree.owedAlone}

// invariant: a case and a pending line name a proof the document owes: a key that leaves the schema takes its
// cases and its lines with it.
func (t Tree) owedAlone() []string {
	return t.accounted(func(l ledger) []string { return l.unowed })
}
