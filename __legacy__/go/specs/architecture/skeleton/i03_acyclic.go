package skeleton

import (
	"slices"
	"strings"
)

var ruleI03 = Rule{ID: "I-03", Name: "no cycle of needs", Protects: "every brick can be built, proved and read before the bricks that need it", Check: Tree.acyclic}

func (t Tree) acyclic() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		if loop := t.cycle(brickPath, []string{brickPath}); loop != nil {
			v = append(v, "a cycle of needs: "+strings.Join(loop, " -> "))
		}
	}
	return v
}

func (t Tree) cycle(start string, trail []string) []string {
	for _, need := range t.Bricks[trail[len(trail)-1]].Needs {
		if need == start {
			return append(trail, need)
		}
		if _, isBrick := t.Bricks[need]; !isBrick || slices.Contains(trail, need) {
			continue
		}
		if loop := t.cycle(start, append(slices.Clone(trail), need)); loop != nil {
			return loop
		}
	}
	return nil
}
