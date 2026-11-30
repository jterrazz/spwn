package skeleton

import (
	"fmt"
	"slices"
	"strings"
)

var ruleI01 = Rule{ID: "I-01", Name: "zones import downward only", Protects: "core/kernel <- core/extension <- core/engine <- core/machine <- core/agent <- core/os <- app; a primitive sees the kernel alone, an extension the API of extensions alone, the store the plugin API alone, and ui sees nothing", Check: Tree.zoneOrder}

func (t Tree) zoneOrder() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		for _, imported := range t.Zones[zonePath].Imports {
			if _, isZone := t.Zones[imported]; !isZone || imported == zonePath {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, which is no other zone", zonePath, imported))
			} else if slices.Contains(t.Zones[imported].Imports, zonePath) {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, which imports it back", zonePath, imported))
			}
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		for _, need := range brick.Needs {
			target, isBrick := t.Bricks[need]
			switch {
			case !isBrick || need == brickPath:
				v = append(v, fmt.Sprintf("%s: needs %s, which is no other brick", brickPath, need))
			case target.Zone != brick.Zone && !slices.Contains(t.Zones[brick.Zone].Imports, target.Zone):
				v = append(v, fmt.Sprintf("%s: needs %s, and %s does not import %s: zones import downward only", brickPath, need, brick.Zone, target.Zone))
			}
		}
	}
	for _, file := range t.zoneFiles(isGo) {
		from := t.zoneOf(file)
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			to := t.zoneOf(inside)
			suite := t.proof(file) && strings.HasPrefix(inside+"/", conformance+"/")
			if !isLocal || to == "" || to == from || slices.Contains(t.Zones[from].Imports, to) || t.specimenInAProof(file, inside) || suite {
				continue
			}
			v = append(v, fmt.Sprintf("%s: imports %s, and %s does not import %s: zones import downward only", file, inside, from, to))
		}
	}
	return v
}

// value: whether an import is the specimen extension, named by a proof: the one extension anything but a program's
// list may name, so that no proof of the core names an extension a program ships.
func (t Tree) specimenInAProof(file, inside string) bool {
	zone := t.Zones[t.zoneOf(inside)]
	return zone.Specimen != "" && t.proof(file) && strings.HasPrefix(inside+"/", zone.Path+"/"+zone.Specimen+"/")
}
