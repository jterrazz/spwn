package skeleton

import (
	"fmt"
)

var ruleI14 = Rule{ID: "I-14", Name: "the engine names no brick of a space", Protects: "the engine runs under the three spaces and composes whole with none: its zone imports the kernel and the APIs alone, so a space can be read, changed or deleted without the engine knowing", Check: Tree.under}

// invariant: the engine stands under the spaces: its zone imports the kernel and the APIs, and nothing else.
func (t Tree) under() []string {
	var v []string
	zone, opened := t.Zones[engineZone]
	if !opened {
		return []string{"product.yaml: " + engineZone + " is no zone: the core is the kernel, the two APIs, the engine and the three spaces"}
	}
	for _, imported := range zone.Imports {
		switch below := t.Zones[imported]; {
		case below.Space != "":
			v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, the space %s: the engine names no brick of a space", engineZone, imported, below.Space))
		case imported != kernel && !below.API:
			v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s: the engine stands on the kernel and the APIs alone", engineZone, imported))
		}
	}
	return v
}
