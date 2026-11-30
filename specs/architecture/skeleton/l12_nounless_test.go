package skeleton_test

var fixturesL12 = []fixture{
	{nounless, "the generic UI that names a noun in an identifier", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\ntype MachineRow struct{}\n"
	}, "app/cli/presentation/ui/table.go: names `machine`, a noun of the command line", "The generic UI names a noun"},
	{nounless, "the generic UI that names a noun of an extension in a literal", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nvar heading = \"Accounts\"\n"
	}, "app/cli/presentation/ui/table.go: names `accounts`, a noun of the command line", ""},
}
