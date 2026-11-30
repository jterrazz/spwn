package skeleton

import (
	"fmt"
	"slices"
)

var ruleL03 = Rule{ID: "L-03", Name: "an extension says how each of its calls is commanded", Protects: "the machinery of a command of an extension is its manifest's, one entry per call it gives or owes with what the call acts on, a thing the program lists, and the same marks a brick has, held to one another the same way, so no law and no generator knows a feature", Check: Tree.machinery}

// value: what a call of an extension may act on.
var targets = []string{"machine", "device", "agent", "project"}

// invariant: an extension says how each of its calls is commanded, in its manifest and nowhere else: one entry per
// call it gives or owes, with what the call acts on. Nothing of a command of an extension is written in the laws.
func (t Tree) machinery() []string {
	var v []string
	nouns := t.listedNouns()
	for _, brickPath := range t.extensions() {
		manifest := t.Bricks[brickPath].Extension
		file := brickPath + "/extension.yaml"
		said := map[string]bool{}
		bare := ""
		for _, c := range manifest.Commands {
			gives := slices.Contains(manifest.Calls, c.Call)
			switch {
			case said[c.Call]:
				v = append(v, fmt.Sprintf("%s: says twice how %s is commanded", file, c.Call))
			case gives && c.Owed:
				v = append(v, fmt.Sprintf("%s: owes %s, which it gives", file, c.Call))
			case !gives && !c.Owed:
				v = append(v, fmt.Sprintf("%s: says how %s is commanded, and does not give it: a call it will give is marked `owed`", file, c.Call))
			}
			said[c.Call] = true
			if !slices.Contains(targets, c.On) {
				v = append(v, fmt.Sprintf("%s: does not say what %s acts on: one of %v", file, c.Call, targets))
			} else if !nouns[c.On+"s"] {
				v = append(v, fmt.Sprintf("%s: says %s acts on `%s`, and nothing declares the call %ss.list: what a call acts on is a thing the program lists", file, c.Call, c.On, c.On))
			}
			if c.Fans && (!c.Far || c.On != "machine") {
				v = append(v, fmt.Sprintf("%s: %s answers for every machine, and is not a call for a machine marked `far`: every machine is the ones of the paired Macs too", file, c.Call))
			}
			if c.Watches && c.Plans {
				v = append(v, fmt.Sprintf("%s: %s answers again at each change and is marked `plans`: a watch changes nothing", file, c.Call))
			}
			if (c.Confirms || c.Names) && !c.Plans {
				v = append(v, fmt.Sprintf("%s: %s asks before it runs and does not change anything: what asks is marked `plans`", file, c.Call))
			}
			if c.Bare && bare != "" {
				v = append(v, fmt.Sprintf("%s: says %s and %s are both its bare noun", file, bare, c.Call))
			}
			if c.Bare {
				bare = c.Call
			}
		}
		for _, call := range manifest.Calls {
			if !said[call] {
				v = append(v, fmt.Sprintf("%s: gives %s and does not say how it is commanded", file, call))
			}
		}
	}
	return v
}
