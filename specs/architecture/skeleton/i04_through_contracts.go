package skeleton

import (
	"fmt"
	"slices"
	"strings"
)

var ruleI04 = Rule{ID: "I-04", Name: "a brick reaches another through its contract, and only if it needs it", Protects: "a brick can change everything behind its contract without breaking a neighbour, and its declaration tells the truth about what it depends on", Check: Tree.throughContracts}

func (t Tree) throughContracts() []string {
	var v []string
	for _, file := range t.goFiles() {
		home := t.brickOf(file)
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			owner := t.brickOf(inside)
			if !isLocal || home == "" || owner == "" || owner == home || t.Bricks[owner].Extension != nil || t.Bricks[home].Extension != nil {
				continue
			}
			door := strings.TrimPrefix(strings.TrimPrefix(inside, owner), "/")
			lists := t.Zones[t.Bricks[home].Zone].Program || t.Bricks[home].Composes
			switch target := t.Bricks[owner]; {
			case !slices.Contains(t.Bricks[home].Needs, owner):
				v = append(v, fmt.Sprintf("%s: imports %s, which %s/%s does not need", file, owner, home, t.Bricks[home].Declaration()))
			case target.Zone != kernel && door == "" && !lists:
				v = append(v, fmt.Sprintf("%s: imports the composition root of %s, which a program or the brick that composes its zone alone lists: a brick reaches another through its contract", file, owner))
			case target.Zone != kernel && door != "" && door != "contract" && !underSpecs(door):
				v = append(v, fmt.Sprintf("%s: imports %s/%s: a brick reaches another through its contract alone", file, owner, door))
			}
		}
	}
	return v
}
