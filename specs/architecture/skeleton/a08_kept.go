package skeleton

import (
	"fmt"
	"path"
	"slices"
	"strings"
)

var ruleA08 = Rule{ID: "A-08", Name: "an extension keeps nothing only the owner can redo", Protects: "a secret, a pairing and a chain of steps are the engine's: what an extension keeps is a history the engine can empty and fill again, so deleting an extension loses nothing of the owner", Check: Tree.kept}

// value: the folders an extension never holds: the custody of a secret, and a chain of steps over what is kept.
var ownersAlone = []string{"vault", "migrations"}

func (t Tree) kept() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		for _, file := range t.files(brickPath, func(string) bool { return true }) {
			for _, segment := range strings.Split(path.Dir(strings.TrimPrefix(file, brickPath+"/")), "/") {
				if slices.Contains(ownersAlone, segment) {
					v = append(v, fmt.Sprintf("%s: an extension keeps nothing only the owner can redo: a folder `%s` is the engine's", file, segment))
				}
			}
		}
	}
	return v
}
