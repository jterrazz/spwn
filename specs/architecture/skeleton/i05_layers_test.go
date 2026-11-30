package skeleton_test

var fixturesI05 = []fixture{
	{layers, "a contract that imports its domain", func(f map[string]string) {
		f["primitives/board/contract/post.go"] = "package contract\n\nimport _ \"spwn.sh/primitives/board/internal/domain\"\n"
	}, "primitives/board/contract/post.go: imports internal/domain: a layer imports only the layers before it", ""},
	{layers, "a domain that imports a gateway of the application", func(f map[string]string) {
		f["primitives/board/internal/domain/board.go"] = "package domain\n\nimport _ \"spwn.sh/primitives/board/internal/application/gateway\"\n"
	}, "primitives/board/internal/domain/board.go: imports internal/application/gateway: a layer imports only the layers before it", ""},
	{layers, "the application of an extension that imports its adapter", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] = "package application\n\nimport _ \"spwn.sh/extensions/accounts/internal/infrastructure/local\"\n"
	}, "extensions/accounts/internal/application/signins.go: imports internal/infrastructure/local: a layer imports only the layers before it", ""},
	{layers, "an adapter that imports the composition root", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board\"\n"
	}, "primitives/board/internal/infrastructure/files/files.go: imports .: a layer imports only the layers before it", ""},
	{layers, "code of an extension outside every layer", func(f map[string]string) {
		f["extensions/accounts/store/x.go"] = "package store\n"
	}, "extensions/accounts/store/x.go: in no layer of the brick", ""},
}
