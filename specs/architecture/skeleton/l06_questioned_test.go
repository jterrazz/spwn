package skeleton_test

import (
	"strings"
)

var fixturesL06 = []fixture{
	{questioned, "a call that asks and says no question", asking(""), "A call asks and says no question"},
	{questioned, "a question that does not say what is lost", asking("    questions: {machines.list: {title: 'Stop it?', detail: 'It stops.'}}\n"), "A question does not say what is lost"},
	{questioned, "a question with no detail", asking("    questions: {machines.list: {title: 'Stop it?', loses: 'Nothing.'}}\n"), ""},
	{questioned, "a question whose title asks nothing", asking("    questions: {machines.list: {title: 'Stop it.', detail: 'It stops.', loses: 'Nothing.'}}\n"), ""},
	{questioned, "a question said by a call that asks nothing", func(f map[string]string) {
		f[machineBrick] += "    questions: {machines.list: {title: 'Stop it?', detail: 'It stops.', loses: 'Nothing.'}}\n"
	}, ""},
	{questioned, "the question of a call the brick does not declare", func(f map[string]string) {
		f[machineBrick] += "    questions: {machines.fly: {title: 'Fly?', detail: 'It flies.', loses: 'Nothing.'}}\n"
	}, ""},
	{questioned, "an extension whose call asks and says no question", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, plans: true, confirms: true", 1)
	}, ""},
	{questioned, "an extension whose call says a question and asks nothing", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, question: {title: 'Stop it?', detail: 'It stops.', loses: 'Nothing.'}", 1)
	}, ""},
}
