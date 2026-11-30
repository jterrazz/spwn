package skeleton

var ruleS11 = Rule{ID: "S-11", Name: "the pending list only shrinks", Protects: "a proof that waits is a line someone removes: a line a case already proves, or a line written twice, fails", Check: Tree.shrinking}

// invariant: the pending list only shrinks: a line a case already proves is removed, and none is written twice.
func (t Tree) shrinking() []string {
	return t.accounted(func(l ledger) []string { return l.shrunk })
}
