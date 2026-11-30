package skeleton_test

var fixturesA03 = []fixture{
	{oneValue, "an extension that exports a second function", func(f map[string]string) {
		f["extensions/storage/extension.go"] += "\nfunc Reset() {}\n"
	}, "extensions/storage: exports [Extension Reset]: an extension exports one value", "An extension exports something beside its value"},
	{oneValue, "an extension that exports a variable", func(f map[string]string) {
		f["extensions/storage/more.go"] = "package storage\n\nvar Default = 1\n"
	}, "extensions/storage: exports [Extension Default]: an extension exports one value", ""},
	{oneValue, "an extension that exports nothing", func(f map[string]string) {
		f["extensions/storage/extension.go"] = "package storage\n\nfunc extension() {}\n"
	}, "extensions/storage: exports []: an extension exports one value", ""},
}
