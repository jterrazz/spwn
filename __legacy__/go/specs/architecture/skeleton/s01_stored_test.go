package skeleton_test

var fixturesS01 = []fixture{
	{stored, "an entry that is a folder with no file of its name", func(f map[string]string) {
		f["store/plugins/clock/entry.yaml"] = "kind: plugin\nsummary: 'The clock.'\nsettings:\n    - {name: clock, summary: 'The clock.'}\n"
	}, ""},
	{stored, "a file of a kind that is no entry", func(f map[string]string) {
		f["store/plugins/notes.md"] = "soon\n"
	}, ""},
	{stored, "an entry filed under another kind", func(f map[string]string) {
		f["store/plugins/timezone.yaml"] = "kind: image\n"
	}, ""},
	{stored, "an entry that still says it is a kit", func(f map[string]string) {
		f["store/plugins/timezone.yaml"] = "kind: kit\n"
	}, ""},
	{stored, "an entry that says its name", func(f map[string]string) {
		f["extensions/accounts/store/sign-in/gh.yaml"] = "kind: sign-in\nname: gh\n"
	}, ""},
	{stored, "an extension that ships entries of a kind it does not declare", func(f map[string]string) {
		f["extensions/accounts/store/setting/timezone.yaml"] = "kind: setting\n"
	}, ""},
}
