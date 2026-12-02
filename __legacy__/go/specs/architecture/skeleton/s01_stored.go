package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strings"
)

var ruleS01 = Rule{ID: "S-01", Name: "the store is entries, each declared", Protects: "everything installable by name is one file, `<kind>/<name>.yaml`, named by its file and declaring its kind alone, of a kind the source lists; a folder beside it only carries its files, and a word the store no longer has is refused with the one it became", Check: Tree.stored}

// value: the kinds the store no longer has, each with the words of its refusal.
var retiredKinds = map[string]string{"kit": "a kit is a plugin pack now: write `kind: pack`, in `packs/`"}

func (t Tree) stored() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		for _, kind := range t.entries(brickPath + "/store") {
			if !slices.Contains(t.Bricks[brickPath].Extension.Kinds, kind.Name()) {
				v = append(v, fmt.Sprintf("%s/store/%s: an extension ships entries of the kinds it declares alone", brickPath, kind.Name()))
			}
		}
	}
	for _, kindPath := range t.kindPaths() {
		for _, entry := range t.entries(kindPath) {
			name, isDocument := strings.CutSuffix(entry.Name(), ".yaml")
			switch {
			case entry.IsDir():
				if _, err := fs.Stat(t.FS, kindPath+"/"+entry.Name()+".yaml"); err != nil {
					v = append(v, fmt.Sprintf("%s/%s: an entry is one file, `%s/<name>.yaml`, and a folder only carries the files of the entry named like it", kindPath, entry.Name(), path.Base(kindPath)))
				}
			case entry.Name() == "README.md":
			case !isDocument:
				v = append(v, fmt.Sprintf("%s/%s: a kind holds its entries, `<name>.yaml`, and its README alone", kindPath, entry.Name()))
			default:
				v = append(v, t.entryDeclared(kindPath, name)...)
			}
		}
	}
	return v
}

func (t Tree) entryDeclared(kindPath, name string) []string {
	var entry map[string]any
	file := kindPath + "/" + name + ".yaml"
	raw, _ := fs.ReadFile(t.FS, file)
	if err := decodeLoose(raw, &entry); err != nil {
		return []string{fmt.Sprintf("%s: it is no document", file)}
	}
	kind, _ := entry["kind"].(string)
	var v []string
	if said, isRetired := retiredKinds[kind]; isRetired {
		v = append(v, fmt.Sprintf("%s: `kind: %s` is no kind now: %s", file, kind, said))
	} else if !slices.Contains([]string{kind, kind + "s"}, path.Base(kindPath)) {
		v = append(v, fmt.Sprintf("%s: an entry declares its own kind, the one of its folder", file))
	}
	if _, named := entry["name"]; named {
		v = append(v, fmt.Sprintf("%s: `name` is no key of an entry: it is named by its file, so remove the line", file))
	}
	return v
}
