package skeleton_test

var fixturesS13 = []fixture{
	{held, "a document described and held by no gate", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/schema\"\n\nvar Document = schema.Document[struct{}]{Kind: \"machinefile\"}\n"
	}, "A document is described and held by no gate"},
	{held, "a document described under another name of the schema", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = "package contract\n\nimport described \"spwn.sh/core/kernel/schema\"\n\ntype file = described.Document[struct{}]\n\nvar Document = file{Kind: \"machinefile\"}\n"
	}, ""},
}
