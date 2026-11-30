package skeleton

var ruleS09 = Rule{ID: "S-09", Name: "every property of a document is proved or pending", Protects: "what is supported is exactly the properties a description lists, and each owes its proofs: a proof with no case and no pending line blocks", Check: Tree.supported}

// invariant: every property a document supports owes its proofs, and each proof is a case or a pending line: a
// property with neither blocks.
func (t Tree) supported() []string {
	return t.accounted(func(l ledger) []string { return l.unproved })
}
