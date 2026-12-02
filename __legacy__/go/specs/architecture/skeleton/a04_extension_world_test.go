package skeleton_test

import (
	"strings"
)

var fixturesA04 = []fixture{
	{world, "the application of an extension that runs a command by itself", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] = "package application\n\nimport _ \"os/exec\"\n"
	}, "An extension runs a command without the handle"},
	{world, "an adapter of an extension that opens a socket", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/local/local.go"] = "package local\n\nimport _ \"net\"\n"
	}, ""},
	{world, "an adapter that touches the host's files without the grant", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = manifest("accounts", strings.Replace(accountsManifest, ", host-files", "", 1))
	}, "An extension touches the host's files without the grant"},
	{world, "the value of an extension that reads the host", func(f map[string]string) {
		f["extensions/storage/extension.go"] = "package storage\n\nimport _ \"os\"\n\nfunc Extension() {}\n"
	}, ""},
}
