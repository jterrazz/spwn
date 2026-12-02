package skeleton

import (
	"fmt"
	"path"
	"slices"
	"strings"
)

var ruleS02 = Rule{ID: "S-02", Name: "the store nests one way", Protects: "the four sizes of the store are read alone and compose upward: an image, a plugin, a plugin pack of plugins, a template of an image and packs; nothing names what is above it, or beside it but a plugin it requires, and every name it gives says it ships with Spwn, `'@spwn/<name>'`, since a bare name is always a file of the owner", Check: Tree.nested}

// value: the sizes of the store, the smallest first, and what each may name: the source it reaches, by the key that
// names it. A template names an image and packs, a pack names plugins, a plugin names the plugins it requires.
var nesting = map[string]map[string]string{
	"images":    {},
	"plugins":   {"requires": "plugins"},
	"packs":     {"plugins": "plugins"},
	"templates": {"image": "images", "packs": "packs"},
}

// value: how a file of the store names another of it: as one that ships with Spwn.
const shipped = "@spwn/"

// invariant: the store nests one way. An entry names only what its size may name, and every name it gives is
// `@spwn/<name>` of an entry of the source below.
func (t Tree) nested() []string {
	var v []string
	for _, entryPath := range t.entryPaths() {
		source := path.Dir(entryPath)
		allowed, sized := nesting[path.Base(source)]
		if !sized || t.Bricks[t.brickOf(entryPath)].Extension != nil {
			continue
		}
		d := t.document(entryPath)
		named := map[string][]string{"packs": d.Packs, "plugins": d.Plugins, "requires": d.Requires}
		if d.Image != "" {
			named["image"] = []string{d.Image}
		}
		for _, key := range []string{"image", "packs", "plugins", "requires"} {
			below, may := allowed[key]
			for _, reference := range named[key] {
				name, ships := strings.CutPrefix(reference, shipped)
				switch {
				case !may:
					v = append(v, fmt.Sprintf("%s: names %s under `%s`, which an entry of %s never does: a template names an image and packs, a pack names plugins, a plugin names the plugins it requires", entryPath, reference, key, path.Base(source)))
				case !ships:
					v = append(v, fmt.Sprintf("%s: names %s under `%s`, which is a file of the owner: what ships names what ships, `'%s%s'`", entryPath, reference, key, shipped, path.Base(reference)))
				case !slices.Contains(t.entryPaths(), path.Dir(source)+"/"+below+"/"+name):
					v = append(v, fmt.Sprintf("%s: names %s under `%s`, which is no entry of %s/%s", entryPath, reference, key, path.Dir(source), below))
				}
			}
		}
	}
	return v
}
