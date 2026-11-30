package skeleton_test

import (
	"strings"
)

var fixturesL06 = []fixture{
	{questioned, "a call that asks and says no question", asking(""),
		"core/machine/machine/brick.yaml: machines.list asks before it runs and does not say its question", "A call asks and says no question"},
	{questioned, "a question that does not say what is lost", asking("    questions: {machines.list: {title: 'Stop it?', detail: 'It stops.'}}\n"),
		"core/machine/machine/brick.yaml: machines.list asks before it runs and its question does not say what it `loses`", "A question does not say what is lost"},
	{questioned, "a question with no detail", asking("    questions: {machines.list: {title: 'Stop it?', loses: 'Nothing.'}}\n"),
		"core/machine/machine/brick.yaml: machines.list asks before it runs and its question has no `detail`", ""},
	{questioned, "a question whose title asks nothing", asking("    questions: {machines.list: {title: 'Stop it.', detail: 'It stops.', loses: 'Nothing.'}}\n"),
		"core/machine/machine/brick.yaml: machines.list asks before it runs, and the title of its question is no question", ""},
	{questioned, "a question said by a call that asks nothing", func(f map[string]string) {
		f[machineBrick] += "    questions: {machines.list: {title: 'Stop it?', detail: 'It stops.', loses: 'Nothing.'}}\n"
	}, "core/machine/machine/brick.yaml: machines.list says a question and asks nothing", ""},
	{questioned, "the question of a call the brick does not declare", func(f map[string]string) {
		f[machineBrick] += "    questions: {machines.fly: {title: 'Fly?', detail: 'It flies.', loses: 'Nothing.'}}\n"
	}, "core/machine/machine/brick.yaml: says the question of machines.fly, and does not declare it", ""},
	{questioned, "an extension whose call asks and says no question", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, plans: true, confirms: true", 1)
	}, "extensions/accounts/extension.yaml: accounts.list asks before it runs and does not say its question", ""},
	{questioned, "an extension whose call says a question and asks nothing", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, question: {title: 'Stop it?', detail: 'It stops.', loses: 'Nothing.'}", 1)
	}, "extensions/accounts/extension.yaml: accounts.list says a question and asks nothing", ""},
}
