package skeleton_test

var fixturesI15 = []fixture{
	{handed, "a program that reaches into a space", func(f map[string]string) {
		f["app/program.go"] = "package app\n\nimport (\n\t_ \"spwn.sh/core\"\n\t_ \"spwn.sh/core/machine/machine\"\n)\n"
	}, "app/program.go: imports core/machine/machine, a brick of the space machine: only `core/core.go` names the bricks of the spaces", "A program reaches into a space"},
	{handed, "a primitive that reaches the contract of a brick of a space", func(f map[string]string) {
		f["primitives/board/composition.go"] = "package board\n\nimport _ \"spwn.sh/core/agent/agent/contract\"\n"
	}, "primitives/board/composition.go: imports core/agent/agent/contract, a brick of the space agent", ""},
	{handed, "a primitive that imports the composed core", func(f map[string]string) {
		f["primitives/board/composition.go"] = "package board\n\nimport _ \"spwn.sh/core\"\n"
	}, "primitives/board/composition.go: imports core: the composed core is a program's to import, and no unit below it", ""},
}
