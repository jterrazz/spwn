package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"slices"
)

var ruleS01 = Rule{ID: "S-01", Name: "the store is entries, each declared", Protects: "everything installable by name is a folder and a manifest, of a kind the source lists", Check: Tree.stored}

func (t Tree) stored() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		for _, kind := range t.entries(brickPath + "/store") {
			if !slices.Contains(t.Bricks[brickPath].Extension.Kinds, kind.Name()) {
				v = append(v, fmt.Sprintf("%s/store/%s: an extension ships entries of the kinds it declares alone", brickPath, kind.Name()))
			}
		}
	}
	for _, entryPath := range t.entryPaths() {
		var entry struct {
			Kind string `yaml:"kind"`
			Name string `yaml:"name"`
		}
		raw, _ := fs.ReadFile(t.FS, entryPath+"/entry.yaml")
		if err := decodeLoose(raw, &entry); err != nil || !slices.Contains([]string{entry.Kind, entry.Kind + "s"}, path.Base(path.Dir(entryPath))) || entry.Name != path.Base(entryPath) {
			v = append(v, fmt.Sprintf("%s: an entry is a folder with an entry.yaml that declares its own kind and name", entryPath))
		}
	}
	return v
}
