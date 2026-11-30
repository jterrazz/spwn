package skeleton_test

import (
	"strings"
)

var fixturesS08 = []fixture{
	{manifests, "a manifest with a key the plugin API does not have", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "colour: blue\n"
	}, "A manifest holds a key its API does not have"},
	{manifests, "a manifest with a key written a letter off", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "sumary: 'The clock.'\n"
	}, ""},
	{manifests, "a manifest that still carries a number", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = "manifest: 2\n" + f["store/plugins/timezone/entry.yaml"]
	}, "A manifest still carries a number"},
	{manifests, "a manifest that says no kind", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = strings.Replace(f["store/plugins/timezone/entry.yaml"], "kind: plugin\n", "", 1)
	}, ""},
	{manifests, "a method that installs an app two ways", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "app:\n    methods:\n        - {os: macos, cask: clock, bun: clock}\n"
	}, "A method installs an app two ways"},
	{manifests, "a setting that says it has an effect, with none in the folder", func(f map[string]string) {
		delete(f, "store/plugins/timezone/effect.go")
	}, ""},
	{manifests, "an effect no setting of the manifest declares", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = strings.Replace(f["store/plugins/timezone/entry.yaml"], ", effect: true", "", 1)
	}, "An effect is declared by no setting"},
}
