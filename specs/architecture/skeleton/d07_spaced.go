package skeleton

import (
	"fmt"
	"slices"
)

var ruleD07 = Rule{ID: "D-07", Name: "an extension declares its space", Protects: "a reader knows which of the three spaces a feature belongs to from its declaration, and the map shows it", Check: Tree.spaced}

// invariant: an extension says which of the three spaces it adds a capability to.
func (t Tree) spaced() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		if space := t.Bricks[brickPath].Extension.Space; !slices.Contains(threeSpaces, space) {
			v = append(v, fmt.Sprintf("%s/extension.yaml: space %q: an extension says which space it adds a capability to, one of %v", brickPath, space, threeSpaces))
		}
	}
	return v
}
