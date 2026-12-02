package skeleton_test

var fixturesL11 = []fixture{
	{presented, "a presenter that imports the brick behind its document", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/core/machine/machine\"\n"
	}, "A presenter imports a brick"},
	{presented, "a presenter that imports the internals of an extension", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/extensions/example/internal/domain\"\n"
	}, ""},
	{presented, "a presenter that imports the vocabulary of calls", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/core/kernel/call\"\n"
	}, "A presenter imports a call"},
	{presented, "the generic UI that learns a noun", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n"
	}, "The generic UI learns a noun"},
	{presented, "a presenter that imports the kernel beyond its pages", func(f map[string]string) {
		f["app/cli/presentation/presenter/blocks.go"] = "package presenter\n\nimport _ \"spwn.sh/core/kernel/failure\"\n"
	}, ""},
}
