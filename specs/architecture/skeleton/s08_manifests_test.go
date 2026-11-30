package skeleton_test

import (
	"strings"
)

var fixturesS08 = []fixture{
	{manifests, "a manifest with a key the plugin API does not have", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "colour: blue\n"
	}, "store/plugins/timezone/entry.yaml:6:1: `colour` is no key of a plugin", "A manifest holds a key its API does not have"},
	{manifests, "a manifest with a key written a letter off", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "sumary: 'The clock.'\n"
	}, "store/plugins/timezone/entry.yaml:6:1: `sumary` is no key of a plugin; the nearest is `summary`", ""},
	{manifests, "a manifest that still carries a number", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = "manifest: 2\n" + f["store/plugins/timezone/entry.yaml"]
	}, "store/plugins/timezone/entry.yaml:1:1: `manifest` is no key of a plugin now: a plugin says its kind and no number, so remove the line", "A manifest still carries a number"},
	{manifests, "a manifest that says no kind", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = strings.Replace(f["store/plugins/timezone/entry.yaml"], "kind: plugin\n", "", 1)
	}, "store/plugins/timezone/entry.yaml:1:1: it has no `kind`: a plugin opens with `kind: plugin`", ""},
	{manifests, "a method that installs an app two ways", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "app:\n    methods:\n        - {os: macos, cask: clock, bun: clock}\n"
	}, "store/plugins/timezone/entry.yaml:8:36: the method 1 of its app has the ways [cask bun], and a method has exactly one of [apt cask bun script path]", "A method installs an app two ways"},
	{manifests, "a setting that says it has an effect, with none in the folder", func(f map[string]string) {
		delete(f, "store/plugins/timezone/effect.go")
	}, "store/plugins/timezone/entry.yaml: a setting says `effect: true`, and the folder holds no `effect.go`", ""},
	{manifests, "an effect no setting of the manifest declares", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = strings.Replace(f["store/plugins/timezone/entry.yaml"], ", effect: true", "", 1)
	}, "store/plugins/timezone/effect.go: an effect no setting of the manifest declares with `effect: true`", "An effect is declared by no setting"},
}
