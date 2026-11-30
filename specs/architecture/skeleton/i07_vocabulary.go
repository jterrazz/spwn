package skeleton

import (
	"fmt"
)

var ruleI07 = Rule{ID: "I-07", Name: "a contract, a domain and an application speak the vocabulary of the kernel", Protects: "the machinery that derives programs is for adapters, proofs and programs alone", Check: Tree.vocabulary}

func (t Tree) vocabulary() []string {
	var v []string
	t.eachImport(func(file string, layer int, _, imported, _ string, _ bool) {
		inside, isLocal := local(imported)
		if isLocal && layer <= applicationLayer && t.Bricks[t.brickOf(inside)].Ring == "machinery" {
			v = append(v, fmt.Sprintf("%s: imports %s, machinery of core: a contract, a domain and an application speak its vocabulary alone", file, inside))
		}
	})
	return v
}
