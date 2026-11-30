package skeleton_test

var fixturesV02 = []fixture{
	{nouns, "two bricks of one name", func(f map[string]string) {
		f["core/machine/board/README.md"] = readme("board", "It is board.")
		f["core/machine/board/brick.yaml"] = brick("board", "outline")
	}, ""},
	{nouns, "an extension that takes the name of a brick of the core", func(f map[string]string) {
		f["extensions/setting/README.md"] = bordered("setting", "It is setting.")
		f["extensions/setting/extension.yaml"] = manifest("setting")
		f["extensions/setting/extension.go"] = "package setting\n\nfunc Extension() {}\n"
	}, ""},
	{nouns, "a call published under the name of a unit it does not need", func(f map[string]string) {
		f["primitives/board/brick.yaml"] = brick("board", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [setting.post]\n")
	}, ""},
	{nouns, "two bricks that give calls under one noun and do not need each other", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "outline", "publishes:\n    calls: [machines.pin]\n")
	}, ""},
}
