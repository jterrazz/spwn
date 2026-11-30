package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"strings"
)

var ruleI11 = Rule{ID: "I-11", Name: "TypeScript keeps the same layers", Protects: "a brick reads the same in both languages: the same folder names, the same direction", Check: Tree.scriptLayers}

func (t Tree) scriptLayers() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		source := brickPath + "/package/src"
		for _, file := range t.files(source, isScript) {
			if strings.Contains(file, ".test.") {
				continue
			}
			dir := strings.TrimPrefix(strings.TrimPrefix(path.Dir(file), source), "/")
			if dir == "" {
				dir = "."
			}
			layer := layerOf(dir)
			if layer < 0 {
				v = append(v, file+": in no layer of the brick")
				continue
			}
			for _, spec := range t.scriptImports(file) {
				within, own := strings.CutPrefix(path.Dir(spec), source)
				target := strings.TrimPrefix(within, "/")
				if target == "" {
					target = "."
				}
				if own && layerOf(target) > layer {
					v = append(v, fmt.Sprintf("%s: imports %s: a layer imports only the layers before it (%s)", file, target, "contract <- domain <- application <- infrastructure <- composition"))
				}
			}
			raw, _ := fs.ReadFile(t.FS, file)
			if said := regexp.MustCompile(`['"]node:(fs|net|http|child_process)[^'"]*['"]`).FindString(string(raw)); said != "" && layer <= domainLayer {
				v = append(v, fmt.Sprintf("%s: imports %s: a contract and a domain do no I/O; what needs the world is a gateway of the application, filled by an adapter", file, strings.Trim(said, `'"`)))
			}
		}
	}
	return v
}
