package skeleton_test

var fixturesS01 = []fixture{
	{stored, "an entry with no manifest", func(f map[string]string) {
		delete(f, "store/plugins/timezone/entry.yaml")
		f["store/plugins/timezone/notes.md"] = "soon\n"
	}, "store/plugins/timezone: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{stored, "an entry filed under another kind", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = "kind: kit\nname: timezone\n"
	}, "store/plugins/timezone: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{stored, "an entry an extension ships under another name", func(f map[string]string) {
		f["extensions/accounts/store/sign-in/gh/entry.yaml"] = "kind: sign-in\nname: github\n"
	}, "extensions/accounts/store/sign-in/gh: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{stored, "an extension that ships entries of a kind it does not declare", func(f map[string]string) {
		f["extensions/accounts/store/setting/timezone/entry.yaml"] = "kind: setting\nname: timezone\n"
	}, "extensions/accounts/store/setting: an extension ships entries of the kinds it declares alone", ""},
}
