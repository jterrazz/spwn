package skeleton_test

var fixturesI09 = []fixture{
	{imports, "an extension that imports a brick of the core", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] = "package application\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n"
	}, "extensions/accounts/internal/application/signins.go: imports spwn.sh/core/machine/machine/contract: an extension imports the API (core/extension), the standard library and itself", "An extension imports a brick of the core"},
	{imports, "an extension that imports another", func(f map[string]string) {
		f["extensions/storage/extension.go"] = "package storage\n\nimport _ \"spwn.sh/extensions/accounts/contract\"\n\nfunc Extension() {}\n"
	}, "extensions/storage/extension.go: imports extensions/accounts/contract: an extension never imports another", "An extension imports another extension"},
	{imports, "an extension that imports the kernel", func(f map[string]string) {
		f["extensions/accounts/contract/list.go"] = "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n"
	}, "extensions/accounts/contract/list.go: imports spwn.sh/core/kernel/call: an extension imports the API", ""},
	{imports, "an extension that imports how the core hosts it", func(f map[string]string) {
		f["extensions/accounts/extension.go"] = "package accounts\n\nimport _ \"spwn.sh/core/engine/host\"\n\nfunc Extension() {}\n"
	}, "extensions/accounts/extension.go: imports spwn.sh/core/engine/host: an extension imports the API", ""},
	{imports, "an extension that imports a library", func(f map[string]string) {
		f["extensions/accounts/internal/domain/signin.go"] = "package domain\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, "extensions/accounts/internal/domain/signin.go: imports go.yaml.in/yaml/v3: an extension imports the API", ""},
	{imports, "code of an extension that is no proof and imports the suite", func(f map[string]string) {
		f["extensions/accounts/extension.go"] = "package accounts\n\nimport _ \"spwn.sh/core/engine/specs/extensiontest\"\n\nfunc Extension() {}\n"
	}, "extensions/accounts/extension.go: imports spwn.sh/core/engine/specs/extensiontest: an extension imports the API", ""},
}
