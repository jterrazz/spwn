package skeleton

import (
	"fmt"
	"slices"
	"strings"
)

var ruleI13 = Rule{ID: "I-13", Name: "the three spaces lean one way", Protects: "the product is three spaces, Machine, Agent and OS, each a zone of the core: Agent may lean on Machine and OS on both, never the reverse, and what they stand on imports none of them", Check: Tree.spaces}

// invariant: the three spaces are zones of the core, one each, each in the folder of its name, and they lean one
// way: a space imports the spaces before it alone. What a space stands on, the kernel, an API or any zone a space
// imports that is none, imports no space.
func (t Tree) spaces() []string {
	var v []string
	held := map[string]string{}
	under := map[string]bool{kernel: true}
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		under[zonePath] = under[zonePath] || zone.API
		if zone.Space == "" {
			continue
		}
		switch other, taken := held[zone.Space]; {
		case !slices.Contains(threeSpaces, zone.Space):
			v = append(v, fmt.Sprintf("%s/zone.yaml: space %q is not one of %v", zonePath, zone.Space, threeSpaces))
		case taken:
			v = append(v, fmt.Sprintf("%s/zone.yaml: the space %s is already %s", zonePath, zone.Space, other))
		case zonePath != "core/"+zone.Space:
			v = append(v, fmt.Sprintf("%s/zone.yaml: the space %s lives in core/%s", zonePath, zone.Space, zone.Space))
		}
		held[zone.Space] = zonePath
		for _, imported := range zone.Imports {
			below := t.Zones[imported].Space
			if below == "" {
				under[imported] = true
			} else if slices.Index(threeSpaces, below) >= slices.Index(threeSpaces, zone.Space) {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s: the spaces lean one way, %s, and the space %s never leans on the space %s", zonePath, imported, strings.Join(threeSpaces, " <- "), zone.Space, below))
			}
		}
	}
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		for _, imported := range zone.Imports {
			if under[zonePath] && zone.Space == "" && t.Zones[imported].Space != "" {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, a space: what a space stands on, the kernel, an API or a zone a space imports, imports no space", zonePath, imported))
			}
		}
	}
	for _, space := range threeSpaces {
		if held[space] == "" {
			v = append(v, fmt.Sprintf("product.yaml: the space %s is no zone: the core is the kernel, the two APIs and the three spaces, core/%s among them", space, space))
		}
	}
	return v
}
