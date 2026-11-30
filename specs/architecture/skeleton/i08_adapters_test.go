package skeleton_test

var fixturesI08 = []fixture{
	{adapters, "an application that names an adapter", func(f map[string]string) {
		f["primitives/board/internal/application/board.go"] = "package application\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/files\"\n"
	}, "primitives/board/internal/application/board.go: imports internal/infrastructure/files: only the composition root names an adapter", ""},
	{adapters, "an adapter that imports another", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/memory/memory.go"] = "package memory\n"
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/memory\"\n"
	}, "primitives/board/internal/infrastructure/files/files.go: imports internal/infrastructure/memory: an adapter never imports another", ""},
}
