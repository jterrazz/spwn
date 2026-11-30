package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
)

var ruleG04 = Rule{ID: "G-04", Name: "a generated type has no twin written by hand", Protects: "a shape Go declares has one owner: TypeScript is handed it generated, and a declaration of the same name written by hand is a second owner that drifts", Check: Tree.twins}

var generatedType = regexp.MustCompile(`(?m)^export (?:interface|type) (\w+)`)

var declaredType = regexp.MustCompile(`(?m)^\s*(?:export\s+)?(?:declare\s+)?(?:interface|type|class|enum)\s+(\w+)`)

// invariant: a type a generator writes for TypeScript is declared by hand in no display, no face and no twin of the
// API. A brick written in TypeScript owns its shapes, and is not read. A rule cannot see a rule copied into another
// language; it sees the copy of a shape, which is where such a copy starts.
func (t Tree) twins() []string {
	var v []string
	owner := map[string]string{}
	scripts := t.zoneFiles(isScript)
	for _, file := range scripts {
		if generated(file) {
			raw, _ := fs.ReadFile(t.FS, file)
			for _, match := range generatedType.FindAllStringSubmatch(string(raw), -1) {
				owner[match[1]] = file
			}
		}
	}
	for _, file := range scripts {
		if generated(file) || t.Bricks[t.brickOf(file)].Language == "typescript" {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, match := range declaredType.FindAllStringSubmatch(string(raw), -1) {
			if from, twin := owner[match[1]]; twin {
				v = append(v, fmt.Sprintf("%s: declares %s, which %s is handed generated from Go: a shape has one owner, and TypeScript imports the generated type", file, match[1], from))
			}
		}
	}
	return v
}
