package skeleton

import (
	"slices"
	"strings"
)

var ruleD02 = Rule{ID: "D-02", Name: "an outline is its README and its declaration, a living unit holds code", Protects: "code enters a unit in a pull request that flips its status, never unseen", Check: Tree.emptiness}

func (t Tree) emptiness() []string {
	var v []string
	outline := func(dir string, declaration ...string) {
		for _, name := range t.files(dir, func(string) bool { return true }) {
			if name != dir+"/README.md" && !slices.Contains(declaration, strings.TrimPrefix(name, dir+"/")) {
				v = append(v, name+": inside an outline, which holds its README and its declaration alone")
			}
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		switch held := t.files(brickPath, func(string) bool { return true }); {
		case brick.Status == "outline" && brick.Extension != nil:
			outline(brickPath, "extension.yaml", "extension.go")
		case brick.Status == "outline":
			outline(brickPath, "brick.yaml")
		case brick.Status == "living" && !slices.ContainsFunc(held, isCode):
			v = append(v, brickPath+": declared living, and holds no code")
		}
	}
	for _, zonePath := range t.zonePaths() {
		if t.Zones[zonePath].Status == "outline" {
			outline(zonePath, "zone.yaml")
		}
	}
	for _, facePath := range t.hostPaths() {
		switch held := t.files(facePath, isCode); {
		case t.Faces[facePath].Status == "outline":
			outline(facePath, "face.yaml")
		case t.Faces[facePath].Status == "living" && len(held) == 0:
			v = append(v, facePath+": declared living, and holds no code")
		}
	}
	for _, unitPath := range t.unitPaths() {
		if unit := t.Units[unitPath]; unit.Status == "outline" && !unit.Inline {
			outline(unitPath, "unit.yaml")
		}
	}
	return v
}
