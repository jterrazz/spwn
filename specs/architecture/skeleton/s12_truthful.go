package skeleton

var ruleS12 = Rule{ID: "S-12", Name: "a case proves what it claims", Protects: "a case is a small document, the exact refusals it is read with, and the proofs it claims: a sentence that changed, or a claim its document does not exercise, fails; and an `effect` it claims is proved by the one run on fake systems, which bites: red without the property, red again with its word swapped", Check: Tree.truthful}

// invariant: a case is true: its document is read with exactly the refusals it says, and it exercises each proof it
// claims; an effect proof is true when it bites.
func (t Tree) truthful() []string {
	return t.accounted(func(l ledger) []string { return l.untrue })
}
