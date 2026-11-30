package skeleton_test

var fixturesS14 = []fixture{
	{retiredApart, "a retired key written among the live ones", func(f map[string]string) {
		f["core/plugin/plugin.go"] += "\nvar gone = schema.Retired(\"colour\", \"it is gone\")\n"
	}, "core/plugin/plugin.go: names a retired key: the keys a document no longer has are one list, in the `retired.go` beside its description", "A retired key sits among the live ones"},
	{retiredApart, "a list of retired keys that imports more than the schema", func(f map[string]string) {
		f["core/plugin/retired.go"] = "package plugin\n\nimport (\n\t_ \"os\"\n\n\t\"spwn.sh/core/kernel/schema\"\n)\n\nvar retired = []schema.Hint{}\n"
	}, "core/plugin/retired.go: imports [os spwn.sh/core/kernel/schema]: the list of retired keys imports the schema alone, and reads nothing", ""},
}
