package skeleton_test

var fixturesL17 = []fixture{
	{mute, "the generic UI that opens a file", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"os\"\n"
	}, "app/cli/presentation/ui/table.go: imports os: what draws answers a value, and does no input and no output", "The generic UI writes"},
	{mute, "a presenter that prints", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport \"fmt\"\n\nfunc Draw() { fmt.Println() }\n"
	}, "app/cli/presentation/presenter/machines.go: says fmt.Print: what draws answers a value, and does no input and no output", ""},
}
