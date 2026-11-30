package skeleton

import (
	"fmt"
	"path"
	"slices"
)

var ruleS02 = Rule{ID: "S-02", Name: "the store nests one way", Protects: "the four sizes of the store are read alone and compose upward: an image, a plugin, a kit of plugins, a template of an image and kits; nothing names what is above it, or beside it but a plugin it requires", Check: Tree.nested}

// value: the sizes of the store, the smallest first, and what each may name: the source it reaches, by the key that
// names it. A template names an image and kits, a kit names plugins, a plugin names the plugins it requires.
var nesting = map[string]map[string]string{
	"images":    {},
	"plugins":   {"requires": "plugins"},
	"kits":      {"plugins": "plugins"},
	"templates": {"image": "images", "kits": "kits"},
}

// invariant: the store nests one way. An entry names only what its size may name, and every name it gives is an
// entry of the source below.
func (t Tree) nested() []string {
	var v []string
	for _, entryPath := range t.entryPaths() {
		source := path.Dir(entryPath)
		allowed, sized := nesting[path.Base(source)]
		if !sized || t.Bricks[t.brickOf(entryPath)].Extension != nil {
			continue
		}
		d := t.document(entryPath)
		named := map[string][]string{"kits": d.Kits, "plugins": d.Plugins, "requires": d.Requires}
		if d.Image != "" {
			named["image"] = []string{d.Image}
		}
		for _, key := range []string{"image", "kits", "plugins", "requires"} {
			below, may := allowed[key]
			for _, name := range named[key] {
				if !may {
					v = append(v, fmt.Sprintf("%s: names %s under `%s`, which an entry of %s never does: a template names an image and kits, a kit names plugins, a plugin names the plugins it requires", entryPath, name, key, path.Base(source)))
				} else if !slices.Contains(t.entryPaths(), path.Dir(source)+"/"+below+"/"+name) {
					v = append(v, fmt.Sprintf("%s: names %s under `%s`, which is no entry of %s/%s", entryPath, name, key, path.Dir(source), below))
				}
			}
		}
	}
	return v
}
