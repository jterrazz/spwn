package skeleton_test

var fixturesL17 = []fixture{
	{mute, "the generic UI that opens a file", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"os\"\n"
	}, "The generic UI writes"},
	{mute, "a presenter that prints", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport \"fmt\"\n\nfunc Draw() { fmt.Println() }\n"
	}, ""},
}
