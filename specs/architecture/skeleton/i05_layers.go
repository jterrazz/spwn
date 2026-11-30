package skeleton

import (
	"fmt"
)

var ruleI05 = Rule{ID: "I-05", Name: "layers import leftward only", Protects: "contract <- domain <- application <- infrastructure <- composition: a rule never depends on a technology", Check: Tree.layers}

func (t Tree) layers() []string {
	var v []string
	outside := t.eachImport(func(file string, layer int, _, _, within string, own bool) {
		if own && layerOf(within) > layer && !(t.proof(file) && layerOf(within) == specsLayer) {
			v = append(v, fmt.Sprintf("%s: imports %s: a layer imports only the layers before it (%s)", file, within, "contract <- domain <- application <- infrastructure <- composition"))
		}
	})
	return append(outside, v...)
}
