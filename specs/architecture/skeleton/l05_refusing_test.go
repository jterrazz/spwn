package skeleton_test

import (
	"strings"
)

var fixturesL05 = []fixture{
	{refusing, "a call of a brick that does not say what it refuses with", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "    refuses: {machines.list: []}\n", "", 1)
	}, "core/machine/machine/brick.yaml: declares machines.list and not what it refuses with", "A call does not say what it refuses with"},
	{refusing, "a command of an extension that does not say what it refuses with", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", refuses: []", "", 1)
	}, "extensions/accounts/extension.yaml: says how accounts.list is commanded and not what it refuses with", ""},
	{refusing, "a call that refuses with a code its `refuses` does not say", func(f map[string]string) {
		f["core/machine/machine/contract/list.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/call\"\n\n" +
			"var Lost = call.Mode{Code: \"machines.lost\", Type: call.Failed, When: \"the machine is lost\", Repair: \"find it\"}\n\n" +
			"var List = call.Declaration[None, Fleet]{\n\tName:   \"machines.list\",\n\tErrors: []call.Mode{Lost},\n}\n"
	}, "core/machine/machine/brick.yaml: machines.list refuses with machines.lost, which its declaration in Go names and `refuses` does not", "A call refuses with a code it does not declare"},
}
