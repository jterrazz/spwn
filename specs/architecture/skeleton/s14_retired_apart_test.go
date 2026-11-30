package skeleton_test

var fixturesS14 = []fixture{
	{retiredApart, "a retired key written among the live ones", func(f map[string]string) {
		f["core/plugin/plugin.go"] += "\nvar gone = schema.Retired(\"colour\", \"it is gone\")\n"
	}, "A retired key sits among the live ones"},
	{retiredApart, "a list of retired keys that imports more than the schema", func(f map[string]string) {
		f["core/plugin/retired.go"] = "package plugin\n\nimport (\n\t_ \"os\"\n\n\t\"spwn.sh/core/kernel/schema\"\n)\n\nvar retired = []schema.Hint{}\n"
	}, ""},
}
