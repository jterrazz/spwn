package skeleton_test

var fixturesI17 = []fixture{
	{"the home has one owner", "a second door opened on the home beside the one handed as its owner", func(f map[string]string) {
		f["core/engine/engine/composition.go"] = "package engine\n\nimport (\n\t_ \"spwn.sh/core/engine/host\"\n\t_ \"spwn.sh/core/kernel/call\"\n)\n\nvar held, _ = system.Folder(home)\n\nvar files = func() { system.Folder(home) }\n"
	}, "The home is opened twice"},
	{"the home has one owner", "the file that names the bricks of the spaces opens the home again for a space", func(f map[string]string) {
		f["core/engine/engine/home.go"] = "package engine\n\nvar held, _ = system.Folder(home)\n"
		f["core/core.go"] = "package core\n\nvar files, _ = system.Folder(home)\n"
	}, ""},
	{"the home has one owner", "an adapter of an extension that opens the home itself", func(f map[string]string) {
		f["core/engine/engine/home.go"] = "package engine\n\nvar held, _ = system.Folder(home)\n"
		f["extensions/accounts/internal/infrastructure/local/local.go"] = "package local\n\nvar files, _ = system.Folder(home)\n"
	}, ""},
}
