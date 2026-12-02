package skeleton_test

var fixturesI01 = []fixture{
	{zoneOrder, "a Machine brick that needs an Agent brick", func(f map[string]string) {
		f["core/machine/setting/brick.yaml"] = brick("setting", "living", "needs: [core/kernel/call, core/agent/agent]\n")
	}, ""},
	{zoneOrder, "the API that imports the core it is hosted by", func(f map[string]string) {
		f["core/extension/extension.go"] = "package extension\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n"
	}, ""},
	{zoneOrder, "a core brick that imports an extension", func(f map[string]string) {
		f["core/machine/setting/composition.go"] = "package setting\n\nimport _ \"spwn.sh/extensions/storage\"\n"
	}, "The core imports an extension"},
	{zoneOrder, "the specimen imported by code that is no proof", func(f map[string]string) {
		f["core/engine/engine/composition.go"] = "package engine\n\nimport _ \"spwn.sh/extensions/example\"\n"
	}, ""},
	{zoneOrder, "the engine that imports a brick of a space", func(f map[string]string) {
		f["core/engine/engine/composition.go"] = "package engine\n\nimport _ \"spwn.sh/core/machine/setting\"\n"
	}, "The engine names a brick of a space"},
	{zoneOrder, "a primitive that imports the API", func(f map[string]string) {
		f["primitives/board/composition.go"] = "package board\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, ""},
	{zoneOrder, "a need that names no brick", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] = brick("image", "outline", "needs: [core/machine/tunnels]\n")
	}, ""},
	{zoneOrder, "a zone that imports no zone", func(f map[string]string) {
		f["primitives/zone.yaml"] = zone("primitives", "imports: [kernel]\n", "standalone: true\n")
	}, ""},
	{zoneOrder, "two zones that import each other", func(f map[string]string) {
		f["core/kernel/zone.yaml"] = zone("core/kernel", "imports: [primitives]\n")
	}, ""},
}
