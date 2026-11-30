package skeleton

import (
	"fmt"
	"slices"
)

var ruleA07 = Rule{ID: "A-07", Name: "an API is a surface and holds no holder", Protects: "what an extension or a plugin is written against is a value and its types: what refuses, scopes or binds one is the engine's, so the surface cannot grow a second owner", Check: Tree.surfaces}

// value: what an API zone may hold beside its flat surface: the same API for the other language, and its cases.
var surfaceHolds = []string{"package", marker}

func (t Tree) surfaces() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		for _, held := range zone.Holds {
			if zone.API && !slices.Contains(surfaceHolds, held) {
				v = append(v, fmt.Sprintf("%s/zone.yaml: holds %s: an API is a surface and holds no holder; what holds a part is the engine's", zonePath, held))
			}
		}
	}
	return v
}
