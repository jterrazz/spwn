package skeleton_test

var fixturesS03 = []fixture{
	{packages, "a plugin that imports the API of extensions", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, "A plugin imports the API of extensions"},
	{packages, "a plugin that imports an extension", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/extensions/storage\"\n"
	}, ""},
	{packages, "a plugin that imports the kernel", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/core/kernel/call\"\n"
	}, "A plugin imports the kernel"},
	{packages, "a plugin that imports a library", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, ""},
	{packages, "a plugin whose effect, not its proof, imports a kit of the plugin API", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/core/plugin/specs/effecttest\"\n"
	}, ""},
	{packages, "the list of the store that imports a brick", func(f map[string]string) {
		f["store/store.go"] = "package store\n\nimport (\n\t_ \"spwn.sh/core/machine/setting/contract\"\n\t_ \"spwn.sh/core/plugin\"\n\t_ \"spwn.sh/store/plugins/timezone\"\n)\n"
	}, ""},
	{packages, "an effect the list of the store does not list", func(f map[string]string) {
		f["store/store.go"] = "package store\n"
	}, "An effect is listed nowhere"},
	{packages, "code of the store beside no plugin", func(f map[string]string) {
		f["store/helpers/apply.go"] = "package helpers\n"
	}, ""},
	{packages, "a second file of code in a plugin", func(f map[string]string) {
		f["store/plugins/timezone/apply.go"] = "package timezone\n"
	}, ""},
}
