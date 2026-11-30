package skeleton_test

var fixturesI05 = []fixture{
	{layers, "a contract that imports its domain", func(f map[string]string) {
		f["primitives/board/contract/post.go"] = "package contract\n\nimport _ \"spwn.sh/primitives/board/internal/domain\"\n"
	}, ""},
	{layers, "a domain that imports a gateway of the application", func(f map[string]string) {
		f["primitives/board/internal/domain/board.go"] = "package domain\n\nimport _ \"spwn.sh/primitives/board/internal/application/gateway\"\n"
	}, ""},
	{layers, "the application of an extension that imports its adapter", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] = "package application\n\nimport _ \"spwn.sh/extensions/accounts/internal/infrastructure/local\"\n"
	}, ""},
	{layers, "an adapter that imports the composition root", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board\"\n"
	}, ""},
	{layers, "code of an extension outside every layer", func(f map[string]string) {
		f["extensions/accounts/store/x.go"] = "package store\n"
	}, ""},
}
