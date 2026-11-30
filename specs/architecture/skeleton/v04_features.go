package skeleton

import (
	"fmt"
	"io/fs"
	"path"
)

var ruleV04 = Rule{ID: "V-04", Name: "an extension is a feature, never a thing a machine can have", Protects: "the list of extensions stays the short list of what spwn can do: an app, a setting or a skill is held by a plugin of the store", Check: Tree.features}

// invariant: no extension has the name of a plugin of the store, or of a command a plugin provides.
func (t Tree) features() []string {
	var v []string
	had := map[string]string{}
	for _, entryPath := range t.entryPaths() {
		if t.Bricks[t.brickOf(entryPath)].Extension != nil {
			continue
		}
		var entry struct {
			Provides []string `yaml:"provides"`
		}
		raw, _ := fs.ReadFile(t.FS, entryPath+"/entry.yaml")
		_ = decodeLoose(raw, &entry)
		for _, name := range append(entry.Provides, path.Base(entryPath)) {
			had[name] = entryPath
		}
	}
	for _, brickPath := range t.extensions() {
		if entryPath, isPackage := had[path.Base(brickPath)]; isPackage {
			v = append(v, fmt.Sprintf("%s: has the name of what the plugin %s gives a machine: an extension adds a capability to the program, and a thing a machine can have is a plugin of the store", brickPath, entryPath))
		}
	}
	return v
}
