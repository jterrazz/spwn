package skeleton_test

import (
	"strings"
)

var fixturesL03 = []fixture{
	{machinery, "an extension that gives a call and not how it is commanded", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "calls: [accounts.list]", "calls: [accounts.list, accounts.sign-in]", 1)
	}, "An extension leaves a command to the generator"},
	{machinery, "an extension that commands a call it neither gives nor owes", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "    - {call: accounts.erase, on: machine}\n"
	}, ""},
	{machinery, "an extension that does not say what a call acts on", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", on: machine", "", 1)
	}, ""},
	{machinery, "an extension with two bare nouns", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "    - {call: accounts.show, on: machine, bare: true, owed: true}\n"
	}, ""},
	{machinery, "an extension whose read asks before it runs", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, confirms: true", 1)
	}, ""},
	{machinery, "an extension that owes a call it gives", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, owed: true", 1)
	}, ""},
	{machinery, "an extension whose call acts on a thing the program does not list", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", on: machine", ", on: agent", 1)
	}, "An extension acts on a thing nothing lists"},
	{machinery, "an extension whose call for every machine no paired Mac reaches", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, fans: true", 1)
	}, ""},
	{machinery, "an extension whose watch changes something", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, watches: true, plans: true", 1)
	}, ""},
}
