package skeleton

import (
	"fmt"
	"slices"
)

var ruleL05 = Rule{ID: "L-05", Name: "every call says what it refuses with", Protects: "a typed action shows the failures of its own call, and an absent list is not an empty one: each call a brick declares has an entry under `refuses`, an extension writes `refuses` in the entry of each command, and the entry of a call that refuses with nothing of its own is empty; each failure the call's declaration in Go names is on it", Check: Tree.refusing}

// invariant: every call says what it refuses with, in the declaration of the unit that owns it: a brick holds one
// entry per call under `refuses`, an extension writes `refuses` in the entry of each command, and the entry of a call
// that refuses with nothing of its own is empty. A call that does not say is refused: a typed action shows the
// failures of its own call, and an absent list is not an empty one. Each failure its declaration in Go names is on
// that list: a list that leaves one out says less than the call refuses with.
func (t Tree) refusing() []string {
	var v []string
	named := t.namedErrors()
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				if c.Refuses == nil {
					v = append(v, fmt.Sprintf("%s/extension.yaml: says how %s is commanded and not what it refuses with: `refuses` is written for every call, empty for one that refuses with nothing of its own", brickPath, c.Call))
					continue
				}
				for _, code := range named[c.Call] {
					if !slices.Contains(c.refused(), code) {
						v = append(v, fmt.Sprintf("%s/extension.yaml: %s refuses with %s, which its declaration in Go names and `refuses` does not", brickPath, c.Call, code))
					}
				}
			}
			continue
		}
		p := brick.Publishes
		for _, name := range slices.Concat(p.Calls, p.Owed) {
			refuses, said := p.Refuses[name]
			if !said {
				v = append(v, fmt.Sprintf("%s/%s: declares %s and not what it refuses with: `refuses` holds one entry per call, empty for a call that refuses with nothing of its own", brickPath, brick.Declaration(), name))
				continue
			}
			for _, code := range named[name] {
				if !slices.Contains(refuses, code) {
					v = append(v, fmt.Sprintf("%s/%s: %s refuses with %s, which its declaration in Go names and `refuses` does not", brickPath, brick.Declaration(), name, code))
				}
			}
		}
	}
	return v
}
