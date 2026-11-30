package skeleton

import (
	"fmt"
	"slices"
)

var ruleL08 = Rule{ID: "L-08", Name: "a call is local unless marked", Protects: "a paired Mac reaches the calls a declaration marks as far and no other: the keys, the secrets, the consents and the memory of this Mac are never marked, a device never clears what is said of itself, and what an extension says acts on this Mac stays on it", Check: Tree.reach}

var hereAlone = []string{"device", "vault", "memory", "permissions"}

var clearedAtHome = "needs.clear"

// invariant: a call is local unless its declaration marks it. What a paired Mac may ask is the list `far` of a
// brick, name by name, or the mark `far` of a command of an extension; what keeps the keys, the secrets, the
// consents and the memory of this Mac is never on it, a device never clears what is said of itself, and what an
// extension says acts on this Mac is answered to this Mac alone.
func (t Tree) reach() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				if c.Far && c.On == "device" {
					v = append(v, fmt.Sprintf("%s/extension.yaml: marks %s as reached from a paired Mac, and it acts on a device: what acts on this Mac is answered to this Mac alone", brickPath, c.Call))
				}
			}
			continue
		}
		declaration := brickPath + "/" + brick.Declaration()
		p := brick.Publishes
		all := slices.Concat(p.Calls, p.Owed)
		for _, name := range p.Far {
			switch {
			case !slices.Contains(all, name):
				v = append(v, fmt.Sprintf("%s: marks %s as reached from a paired Mac, and does not declare it", declaration, name))
			case slices.Contains(hereAlone, brick.Name):
				v = append(v, fmt.Sprintf("%s: marks %s as reached from a paired Mac: a call of `%s` is answered to this Mac alone", declaration, name, brick.Name))
			case name == clearedAtHome:
				v = append(v, fmt.Sprintf("%s: marks %s as reached from a paired Mac: a device never clears what is said of itself", declaration, name))
			}
		}
		for _, name := range p.Plans {
			if !slices.Contains(all, name) {
				v = append(v, fmt.Sprintf("%s: says %s can be planned, and does not declare it", declaration, name))
			}
		}
	}
	return v
}
