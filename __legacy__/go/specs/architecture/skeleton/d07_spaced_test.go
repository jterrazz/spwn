package skeleton_test

import (
	"strings"
)

var fixturesD07 = []fixture{
	{spaced, "an extension that says no space", func(f map[string]string) {
		f["extensions/storage/extension.yaml"] = strings.Replace(manifest("storage"), "space: machine\n", "", 1)
	}, "An extension says no space"},
	{spaced, "an extension in a space the product does not have", func(f map[string]string) {
		f["extensions/storage/extension.yaml"] = strings.Replace(manifest("storage"), "space: machine", "space: cloud", 1)
	}, ""},
}
