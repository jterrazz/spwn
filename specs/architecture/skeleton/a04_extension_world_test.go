package skeleton_test

import (
	"strings"
)

var fixturesA04 = []fixture{
	{world, "the application of an extension that runs a command by itself", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] = "package application\n\nimport _ \"os/exec\"\n"
	}, "extensions/accounts/internal/application/signins.go: imports os/exec: the contract, the domain and the application of an extension reach a machine through the handle", "An extension runs a command without the handle"},
	{world, "an adapter of an extension that opens a socket", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/local/local.go"] = "package local\n\nimport _ \"net\"\n"
	}, "extensions/accounts/internal/infrastructure/local/local.go: imports net: no grant opens it to an extension", ""},
	{world, "an adapter that touches the host's files without the grant", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = manifest("accounts", strings.Replace(accountsManifest, ", host-files", "", 1))
	}, "extensions/accounts/internal/infrastructure/local/local.go: imports os: only an adapter of an extension that declares the grant `host-files` touches a file of the host", "An extension touches the host's files without the grant"},
	{world, "the value of an extension that reads the host", func(f map[string]string) {
		f["extensions/storage/extension.go"] = "package storage\n\nimport _ \"os\"\n\nfunc Extension() {}\n"
	}, "extensions/storage/extension.go: imports os: only an adapter of an extension", ""},
}
