package skeleton

import (
	"fmt"
)

var ruleI02 = Rule{ID: "I-02", Name: "a primitive needs no brick", Protects: "a primitive stands alone: it can be used, and judged, with nothing else of the product", Check: Tree.standalone}

func (t Tree) standalone() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		for _, need := range brick.Needs {
			if t.Bricks[need].Zone == brick.Zone && t.Zones[brick.Zone].Standalone {
				v = append(v, fmt.Sprintf("%s: needs %s, and a brick of %s needs no brick of it", brickPath, need, brick.Zone))
			}
		}
	}
	return v
}
