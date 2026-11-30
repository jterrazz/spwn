package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"strings"
)

var ruleR01 = Rule{ID: "R-01", Name: "only the list of a program names an extension", Protects: "an extension is added or deleted with an empty diff in the core, the primitives, ui and the faces", Check: Tree.unnamed}

func (t Tree) unnamed() []string {
	var v []string
	type name struct {
		extension, word string
		says            *regexp.Regexp
	}
	var names []name
	home := ""
	for _, brickPath := range t.extensions() {
		brick := t.Bricks[brickPath]
		if home = brick.Zone; t.Zones[home].Specimen == path.Base(brickPath) {
			continue
		}
		for _, given := range brick.Extension.Names() {
			if given != marker {
				names = append(names, name{brickPath, given, word(given)})
			}
		}
	}
	for _, file := range t.zoneFiles(func(string) bool { return true }) {
		program := t.Zones[t.zoneOf(file)].Program
		if t.zoneOf(file) == home || strings.Contains(file, ".generated.") || program && (file == t.zoneOf(file)+"/"+programsList || t.proof(file)) {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, name := range names {
			if name.says.Match(raw) {
				v = append(v, fmt.Sprintf("%s: says %q, a name %s gives: only the list of a program, `%s`, names an extension", file, name.word, name.extension, programsList))
			}
		}
	}
	return v
}
