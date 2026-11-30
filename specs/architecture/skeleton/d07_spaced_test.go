package skeleton_test

import (
	"strings"
)

var fixturesD07 = []fixture{
	{spaced, "an extension that says no space", func(f map[string]string) {
		f["extensions/storage/extension.yaml"] = strings.Replace(manifest("storage"), "space: machine\n", "", 1)
	}, `extensions/storage/extension.yaml: space "": an extension says which space it adds a capability to, one of [machine agent os]`, "An extension says no space"},
	{spaced, "an extension in a space the product does not have", func(f map[string]string) {
		f["extensions/storage/extension.yaml"] = strings.Replace(manifest("storage"), "space: machine", "space: cloud", 1)
	}, `extensions/storage/extension.yaml: space "cloud"`, ""},
}
