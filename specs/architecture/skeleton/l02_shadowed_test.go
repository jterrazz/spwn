package skeleton_test

import (
	"strings"
)

var fixturesL02 = []fixture{
	{shadowed, "an extension named as a word that stands alone", func(f map[string]string) {
		f["extensions/open/README.md"] = bordered("open", "It is open.")
		f["extensions/open/extension.yaml"] = manifest("open")
	}, "extensions/open/extension.yaml: is named `open`, a word the command line says already: `spwn open`", "An extension takes a word of the command line"},
	{shadowed, "an extension named as a noun of the core", func(f map[string]string) {
		f["extensions/machines/README.md"] = bordered("machines", "It is machines.")
		f["extensions/machines/extension.yaml"] = manifest("machines")
	}, "extensions/machines/extension.yaml: is named `machines`, a word the command line says already: `spwn machines list`", ""},
	{shadowed, "an extension named as the hidden noun", func(f map[string]string) {
		f["extensions/internal/README.md"] = bordered("internal", "It is internal.")
		f["extensions/internal/extension.yaml"] = manifest("internal")
	}, "extensions/internal/extension.yaml: is named `internal`, the hidden noun of the command line", ""},
	{shadowed, "a brick named as a noun another brick gives", func(f map[string]string) {
		f["core/machine/machines/README.md"] = outlined("machines", "It is machines.")
		f["core/machine/machines/brick.yaml"] = brick("machines", "outline")
	}, "core/machine/machines/brick.yaml: is named `machines`, the noun of calls core/machine/machine gives, and gives none of them", "A brick takes the noun of another"},
	{shadowed, "a brick named as a word that stands alone", func(f map[string]string) {
		f["core/engine/open/README.md"] = outlined("open", "It is open.")
		f["core/engine/open/brick.yaml"] = brick("open", "outline")
	}, "core/engine/open/brick.yaml: is named `open`, a word the command line says already: `spwn open`", ""},
	{shadowed, "an extension that gives a command under a noun of the core", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "calls: [accounts.list]", "calls: [accounts.list, machines.sign-in]", 1)
	}, "extensions/accounts/extension.yaml: gives the call machines.sign-in: an extension adds a command under its own noun, `accounts`, and no other", "An extension takes a noun of the core"},
	{shadowed, "an extension named as a noun the Agent space gave up", func(f map[string]string) {
		f["extensions/rooms/README.md"] = bordered("rooms", "It is here.")
		f["extensions/rooms/extension.yaml"] = manifest("rooms")
	}, "extensions/rooms/extension.yaml: is named `rooms`, a word the command line no longer says", "An extension takes a word the command line gave up"},
	{shadowed, "an extension named as the help", func(f map[string]string) {
		f["extensions/help/README.md"] = bordered("help", "It is help.")
		f["extensions/help/extension.yaml"] = manifest("help")
	}, "extensions/help/extension.yaml: is named `help`, a word the command line no longer says", ""},
}
