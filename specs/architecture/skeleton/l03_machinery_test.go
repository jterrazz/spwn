package skeleton_test

import (
	"strings"
)

var fixturesL03 = []fixture{
	{machinery, "an extension that gives a call and not how it is commanded", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "calls: [accounts.list]", "calls: [accounts.list, accounts.sign-in]", 1)
	}, "extensions/accounts/extension.yaml: gives accounts.sign-in and does not say how it is commanded", "An extension leaves a command to the generator"},
	{machinery, "an extension that commands a call it neither gives nor owes", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "    - {call: accounts.erase, on: machine}\n"
	}, "extensions/accounts/extension.yaml: says how accounts.erase is commanded, and does not give it: a call it will give is marked `owed`", ""},
	{machinery, "an extension that does not say what a call acts on", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", on: machine", "", 1)
	}, "extensions/accounts/extension.yaml: does not say what accounts.list acts on: one of [machine device agent project]", ""},
	{machinery, "an extension with two bare nouns", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "    - {call: accounts.show, on: machine, bare: true, owed: true}\n"
	}, "extensions/accounts/extension.yaml: says accounts.list and accounts.show are both its bare noun", ""},
	{machinery, "an extension whose read asks before it runs", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, confirms: true", 1)
	}, "extensions/accounts/extension.yaml: accounts.list asks before it runs and does not change anything: what asks is marked `plans`", ""},
	{machinery, "an extension that owes a call it gives", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, owed: true", 1)
	}, "extensions/accounts/extension.yaml: owes accounts.list, which it gives", ""},
	{machinery, "an extension whose call acts on a thing the program does not list", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", on: machine", ", on: agent", 1)
	}, "extensions/accounts/extension.yaml: says accounts.list acts on `agent`, and nothing declares the call agents.list", "An extension acts on a thing nothing lists"},
	{machinery, "an extension whose call for every machine no paired Mac reaches", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, fans: true", 1)
	}, "extensions/accounts/extension.yaml: accounts.list answers for every machine, and is not a call for a machine marked `far`", ""},
	{machinery, "an extension whose watch changes something", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, watches: true, plans: true", 1)
	}, "extensions/accounts/extension.yaml: accounts.list answers again at each change and is marked `plans`", ""},
}
