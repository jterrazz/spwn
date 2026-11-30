package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strings"

	"spwn.sh/core/plugin"
)

var ruleS08 = Rule{ID: "S-08", Name: "the document of a plugin is a manifest of the plugin API", Protects: "what a plugin may hold and declare is a closed list of contribution points, the keys `plugin.Document` describes: a key it does not describe is refused with its line, its column and the nearest key, a manifest says its kind and no number, and a setting says it has an effect exactly when the folder holds one", Check: Tree.manifests}

// invariant: the document of a plugin is a manifest of the plugin API and nothing more: it is read whole by the one
// description of the API, every refusal said with its line and its column, it is named after its folder, and its
// settings say they have an effect exactly when the folder holds one.
func (t Tree) manifests() []string {
	var v []string
	for _, pluginPath := range t.pluginPaths() {
		m, _, err := t.manifest(pluginPath)
		if err != nil {
			v = append(v, strings.Split(err.Error(), "\n")...)
			continue
		}
		_, missing := fs.Stat(t.FS, pluginPath+"/"+effectFile)
		says := slices.ContainsFunc(m.Settings, func(setting plugin.Setting) bool { return setting.Effect })
		switch {
		case m.Name != path.Base(pluginPath):
			v = append(v, fmt.Sprintf("%s/entry.yaml: declares the plugin %q", pluginPath, m.Name))
		case says && missing != nil:
			v = append(v, fmt.Sprintf("%s/entry.yaml: a setting says `effect: true`, and the folder holds no `%s`", pluginPath, effectFile))
		case !says && missing == nil:
			v = append(v, fmt.Sprintf("%s/%s: an effect no setting of the manifest declares with `effect: true`", pluginPath, effectFile))
		}
	}
	return v
}
