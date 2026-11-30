package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"strings"
)

var ruleD04 = Rule{ID: "D-04", Name: "a display never fetches", Protects: "a display draws the document it is given, so every face shows the same thing: it imports its own files, the generated types of its contract, the API and ui", Check: Tree.displays}

var fetches = regexp.MustCompile(`\b(fetch|XMLHttpRequest|WebSocket|EventSource)\b`)

func (t Tree) displays() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		display := brickPath + "/display"
		for _, file := range t.files(display, isScript) {
			raw, _ := fs.ReadFile(t.FS, file)
			if said := fetches.FindString(string(raw)); said != "" {
				v = append(v, fmt.Sprintf("%s: says %s: a display never fetches; it draws the document it is given, and a face does the asking", file, said))
			}
			for _, spec := range t.scriptImports(file) {
				if !strings.HasPrefix(spec, display+"/") && t.zoneOf(spec) != "ui" && spec != scriptAPI && !proves(file, spec) {
					v = append(v, fmt.Sprintf("%s: imports %s: a display imports its own files, the generated types of its contract, the API (%s) and ui", file, spec, scriptAPI))
				}
			}
		}
	}
	return v
}
