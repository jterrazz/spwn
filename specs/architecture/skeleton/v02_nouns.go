package skeleton

import (
	"fmt"
	"slices"
	"strings"
)

var ruleV02 = Rule{ID: "V-02", Name: "one noun, one owner", Protects: "a call is answered by exactly one unit, under the noun the command line says: no two units have one name, and two bricks give calls under one noun only when one needs the other", Check: Tree.nouns}

func (t Tree) nouns() []string {
	var v []string
	named := map[string]string{}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if other, taken := named[brick.Name]; taken {
			v = append(v, fmt.Sprintf("%s: %s already has that name, and a call is named <brick>.<verb>", brickPath, other))
		}
		named[brick.Name] = brickPath
	}
	needs := func(brickPath, other string) bool { return slices.Contains(t.Bricks[brickPath].Needs, other) }
	givers := map[string][]string{}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.Extension != nil {
			continue
		}
		for _, published := range slices.Concat(brick.Publishes.Calls, brick.Publishes.Owed) {
			noun, _, _ := strings.Cut(published, ".")
			holder, isName := named[noun]
			switch {
			case isName && holder != brickPath && t.Bricks[holder].Zone != kernel && !needs(brickPath, holder):
				v = append(v, fmt.Sprintf("%s/brick.yaml: gives %s under `%s`, the name of %s, which it does not need", brickPath, published, noun, holder))
			default:
				for _, other := range givers[noun] {
					if other != brickPath && !needs(brickPath, other) && !needs(other, brickPath) {
						v = append(v, fmt.Sprintf("%s/brick.yaml: gives %s under the noun `%s`, which %s gives too: two bricks share a noun only when one needs the other", brickPath, published, noun, other))
					}
				}
			}
			if !slices.Contains(givers[noun], brickPath) {
				givers[noun] = append(givers[noun], brickPath)
			}
		}
	}
	return v
}
