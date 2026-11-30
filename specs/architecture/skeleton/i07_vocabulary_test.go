package skeleton_test

var fixturesI07 = []fixture{
	{vocabulary, "an application that speaks the machinery of the kernel", func(f map[string]string) {
		f["primitives/board/brick.yaml"] = brick("board", "living", "needs: [core/kernel/call, core/kernel/command]\n", "publishes:\n    calls: [board.post]\n")
		f["primitives/board/internal/application/board.go"] = "package application\n\nimport _ \"spwn.sh/core/kernel/command\"\n"
	}, "primitives/board/internal/application/board.go: imports core/kernel/command, machinery of core", ""},
}
