package skeleton_test

var fixturesS03 = []fixture{
	{packages, "a plugin that imports the API of extensions", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, "store/plugins/timezone/effect.go: imports spwn.sh/core/extension: the code of a plugin imports the plugin API (core/plugin) and the standard library", "A plugin imports the API of extensions"},
	{packages, "a plugin that imports an extension", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/extensions/storage\"\n"
	}, "store/plugins/timezone/effect.go: imports spwn.sh/extensions/storage: the code of a plugin imports the plugin API", ""},
	{packages, "a plugin that imports the kernel", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/core/kernel/call\"\n"
	}, "store/plugins/timezone/effect.go: imports spwn.sh/core/kernel/call: the code of a plugin imports the plugin API", "A plugin imports the kernel"},
	{packages, "a plugin that imports a library", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, "store/plugins/timezone/effect.go: imports go.yaml.in/yaml/v3: the code of a plugin imports the plugin API", ""},
	{packages, "a plugin whose effect, not its proof, imports a kit of the plugin API", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/core/plugin/specs/effecttest\"\n"
	}, "store/plugins/timezone/effect.go: imports spwn.sh/core/plugin/specs/effecttest: the code of a plugin imports the plugin API", ""},
	{packages, "the list of the store that imports a brick", func(f map[string]string) {
		f["store/store.go"] = "package store\n\nimport (\n\t_ \"spwn.sh/core/machine/setting/contract\"\n\t_ \"spwn.sh/core/plugin\"\n\t_ \"spwn.sh/store/plugins/timezone\"\n)\n"
	}, "store/store.go: imports spwn.sh/core/machine/setting/contract: the code of a plugin imports the plugin API", ""},
	{packages, "an effect the list of the store does not list", func(f map[string]string) {
		f["store/store.go"] = "package store\n"
	}, "store/plugins/timezone/effect.go: an effect no line of store/store.go lists", "An effect is listed nowhere"},
	{packages, "code of the store beside no plugin", func(f map[string]string) {
		f["store/helpers/apply.go"] = "package helpers\n"
	}, "store/helpers/apply.go: code of the store is the list, `store/store.go`, and an `effect.go` beside the document of a plugin", ""},
	{packages, "a second file of code in a plugin", func(f map[string]string) {
		f["store/plugins/timezone/apply.go"] = "package timezone\n"
	}, "store/plugins/timezone/apply.go: code of the store is the list", ""},
}
