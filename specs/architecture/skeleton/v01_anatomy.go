package skeleton

import (
	"fmt"
	"path"
	"slices"
	"strings"
)

var ruleV01 = Rule{ID: "V-01", Name: "a brick holds only the names of the anatomy", Protects: "every brick reads the same way, in Go and in TypeScript", Check: Tree.anatomy}

var // value: the names a brick's folder may hold, and nothing else.
facets = []string{"README.md", "brick.yaml", "contract", "internal", "composition.go", "specs", "skill", "page", "display", "package"}

var // value: the names the folder of an extension may hold: the same anatomy, declared by its one value.
extensionFacets = []string{"README.md", "extension.yaml", "extension.go", "contract", "internal", "specs", "skill", "page", "display", "store"}

var // value: the names the folder of the program may hold, beside its faces.
programFacets = []string{"README.md", programFile, programsList, "program.go", "specs"}

func (t Tree) anatomy() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		if zone.Program {
			continue
		}
		for _, entry := range t.entries(zonePath) {
			name := entry.Name()
			_, isBrick := t.Bricks[zonePath+"/"+name]
			ofTheAPI := zone.API && !entry.IsDir() && (isGo(name) || name == "api.txt" || strings.HasSuffix(name, ".schema.json"))
			ofTheSource := zone.Effects != nil && name == storesList
			if !isBrick && !ofTheAPI && !ofTheSource && name != "README.md" && name != "zone.yaml" && !slices.Contains(zone.Holds, name) && !zone.kind(name) {
				v = append(v, fmt.Sprintf("%s/%s: neither a brick nor a name its zone declares", zonePath, name))
			}
		}
	}
	for _, parent := range t.parents() {
		for _, entry := range t.entries(parent) {
			composed := parent == path.Dir(coreFile) && (parent+"/"+entry.Name() == coreFile || entry.Name() == marker)
			if _, isZone := t.Zones[parent+"/"+entry.Name()]; !isZone && entry.Name() != "README.md" && !composed {
				v = append(v, fmt.Sprintf("%s/%s: sits among zones and is not one", parent, entry.Name()))
			}
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		for _, entry := range t.entries(brickPath) {
			name := entry.Name()
			known := slices.Contains(facets, name)
			switch {
			case brick.Extension != nil:
				known = slices.Contains(extensionFacets, name)
			case brick.Zone == kernel:
				known = name == "README.md" || name == "brick.yaml" || !entry.IsDir() && isGo(name)
			case t.Zones[brick.Zone].Program:
				known = slices.Contains(programFacets, name) || slices.Contains(brick.Faces, name)
			}
			if !known {
				v = append(v, fmt.Sprintf("%s/%s: not a name of the anatomy", brickPath, name))
			}
		}
		for _, entry := range t.entries(brickPath + "/internal") {
			if !slices.Contains(layers, "internal/"+entry.Name()) {
				v = append(v, fmt.Sprintf("%s/internal/%s: not a layer", brickPath, entry.Name()))
			}
		}
	}
	return v
}
