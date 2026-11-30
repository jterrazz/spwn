package skeleton_test

var fixturesL11 = []fixture{
	{presented, "a presenter that imports the brick behind its document", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/core/machine/machine\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports core/machine/machine: a presenter is handed the documents of a contract, and nothing else of a brick or an extension", "A presenter imports a brick"},
	{presented, "a presenter that imports the internals of an extension", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/extensions/example/internal/domain\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports extensions/example/internal/domain: a presenter is handed the documents of a contract", ""},
	{presented, "a presenter that imports the vocabulary of calls", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/core/kernel/call\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports core/kernel/call: a presenter imports no call", "A presenter imports a call"},
	{presented, "the generic UI that learns a noun", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n"
	}, "app/cli/presentation/ui/table.go: imports core/machine/machine/contract: the generic UI of the command line knows no noun", "The generic UI learns a noun"},
	{presented, "a presenter that imports the kernel beyond its pages", func(f map[string]string) {
		f["app/cli/presentation/presenter/blocks.go"] = "package presenter\n\nimport _ \"spwn.sh/core/kernel/failure\"\n"
	}, "app/cli/presentation/presenter/blocks.go: imports core/kernel/failure: a presenter is handed the documents of a contract", ""},
}
