package skeleton_test

var fixturesA03 = []fixture{
	{oneValue, "an extension that exports a second function", func(f map[string]string) {
		f["extensions/storage/extension.go"] += "\nfunc Reset() {}\n"
	}, "An extension exports something beside its value"},
	{oneValue, "an extension that exports a variable", func(f map[string]string) {
		f["extensions/storage/more.go"] = "package storage\n\nvar Default = 1\n"
	}, ""},
	{oneValue, "an extension that exports nothing", func(f map[string]string) {
		f["extensions/storage/extension.go"] = "package storage\n\nfunc extension() {}\n"
	}, ""},
}
