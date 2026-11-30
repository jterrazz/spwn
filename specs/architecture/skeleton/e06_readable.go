package skeleton

var ruleE06 = Rule{ID: "E-06", Name: "a failure and a finding are written where they are declared", Protects: "every sentence of the engine is read from its declaration, so a story is held to its words: a failure is one literal with its code, its type, its sentence and its repair under their names, each a text, and no function builds one; the sentence of a finding is written where the finding is", Check: Tree.readable}

// invariant: a failure and a finding are written where they are declared. A failure is one literal with its code,
// its type, its sentence and its repair under their names, each a text, and no function builds one; the sentence of
// a finding is written where the finding is. So every sentence the engine says is read from its declaration, and a
// story can be held to the words.
func (t Tree) readable() []string {
	return t.declaredSentences().wrong
}
