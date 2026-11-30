package skeleton

import (
	"fmt"
	"path"
	"slices"
	"strings"
)

var ruleS03 = Rule{ID: "S-03", Name: "the code of a plugin imports the plugin API alone", Protects: "a plugin of the store is read, proved and deleted alone: its code is one effect beside its manifest, listed by one line of the store, that knows the plugin API and the standard library, and no extension, no API of extensions, no kernel and no brick; its proof may use the kits of the plugin API, under its `specs/`", Check: Tree.pluginCode}

// value: the zones that are a source: the ones that list kinds.
func (t Tree) sources() []string {
	return slices.DeleteFunc(t.zonePaths(), func(zonePath string) bool { return len(t.Zones[zonePath].Kinds) == 0 })
}

// invariant: the code of a source is its list and the effects it lists. An effect is one file beside the manifest of
// its plugin, imports the plugin API and the standard library, and is listed.
func (t Tree) pluginCode() []string {
	var v []string
	for _, zonePath := range t.sources() {
		list := zonePath + "/" + storesList
		listed := t.imports(list)
		for _, file := range t.files(zonePath, isGo) {
			dir := path.Dir(file)
			isEntry := slices.Contains(t.entryPaths(), dir)
			isEffect := isEntry && (path.Base(file) == effectFile || t.proof(file))
			if isEffect && t.Zones[zonePath].Effects == nil {
				v = append(v, fmt.Sprintf("%s: an effect, in a source whose `zone.yaml` declares no effects", file))
			}
			if file != list && !isEffect {
				v = append(v, fmt.Sprintf("%s: code of the store is the list, `%s`, and an `%s` beside the document of a plugin", file, list, effectFile))
				continue
			}
			for _, imported := range t.imports(file) {
				inside, isLocal := local(imported)
				first, _, _ := strings.Cut(imported, "/")
				switch {
				case !isLocal && !strings.Contains(first, "."), inside == pluginAPI, inside == dir && t.proof(file), strings.HasPrefix(inside, pluginAPI+"/specs/") && t.proof(file):
				case file == list && slices.Contains(t.entryPaths(), inside):
				default:
					v = append(v, fmt.Sprintf("%s: imports %s: the code of a plugin imports the plugin API (%s) and the standard library, never the kernel, the API of extensions, an extension or a brick", file, imported, pluginAPI))
				}
			}
			if isEffect && !t.proof(file) && !slices.Contains(listed, Module+"/"+dir) {
				v = append(v, fmt.Sprintf("%s: an effect no line of %s lists", file, list))
			}
		}
	}
	return v
}
