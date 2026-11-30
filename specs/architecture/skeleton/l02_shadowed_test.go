package skeleton_test

import (
	"strings"
)

var fixturesL02 = []fixture{
	{shadowed, "an extension named as a word that stands alone", func(f map[string]string) {
		f["extensions/open/README.md"] = bordered("open", "It is open.")
		f["extensions/open/extension.yaml"] = manifest("open")
	}, "An extension takes a word of the command line"},
	{shadowed, "an extension named as a noun of the core", func(f map[string]string) {
		f["extensions/machines/README.md"] = bordered("machines", "It is machines.")
		f["extensions/machines/extension.yaml"] = manifest("machines")
	}, ""},
	{shadowed, "an extension named as the hidden noun", func(f map[string]string) {
		f["extensions/internal/README.md"] = bordered("internal", "It is internal.")
		f["extensions/internal/extension.yaml"] = manifest("internal")
	}, ""},
	{shadowed, "a brick named as a noun another brick gives", func(f map[string]string) {
		f["core/machine/machines/README.md"] = outlined("machines", "It is machines.")
		f["core/machine/machines/brick.yaml"] = brick("machines", "outline")
	}, "A brick takes the noun of another"},
	{shadowed, "a brick named as a word that stands alone", func(f map[string]string) {
		f["core/engine/open/README.md"] = outlined("open", "It is open.")
		f["core/engine/open/brick.yaml"] = brick("open", "outline")
	}, ""},
	{shadowed, "an extension that gives a command under a noun of the core", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "calls: [accounts.list]", "calls: [accounts.list, machines.sign-in]", 1)
	}, "An extension takes a noun of the core"},
	{shadowed, "an extension named as a noun the Agent space gave up", func(f map[string]string) {
		f["extensions/rooms/README.md"] = bordered("rooms", "It is here.")
		f["extensions/rooms/extension.yaml"] = manifest("rooms")
	}, "An extension takes a word the command line gave up"},
	{shadowed, "an extension named as the help", func(f map[string]string) {
		f["extensions/help/README.md"] = bordered("help", "It is help.")
		f["extensions/help/extension.yaml"] = manifest("help")
	}, ""},
}
