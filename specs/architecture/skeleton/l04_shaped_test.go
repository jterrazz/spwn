package skeleton_test

import (
	"strings"
)

var fixturesL04 = []fixture{
	{shaped, "a call that does not say what it takes", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "    inputs: {machines.list: []}\n", "", 1)
	}, "A call does not say what it takes"},
	{shaped, "the inputs of a call the brick does not declare", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "{machines.list: []}", "{machines.list: [], machines.fly: []}", 1)
	}, ""},
	{shaped, "an input that does not say where it is written", taking("{name: name, of: machines}"), ""},
	{shaped, "an option a mark offers, declared as an input", taking("{name: plan, as: switch}"), "A call declares an option that is machinery"},
	{shaped, "an input that does not say what it holds", taking("{name: name, as: argument}"), "An input holds nothing a field can be drawn from"},
	{shaped, "an input of a kind nothing knows", taking("{name: size, as: option, takes: bytes}"), ""},
	{shaped, "a name of a noun the program does not list", taking("{name: agent, as: argument, of: agents}"), "An input names a thing nothing lists"},
	{shaped, "a switch that holds a value", taking("{name: all, as: switch, takes: text}"), ""},
	{shaped, "a required argument after one that is not", taking("{name: first, as: argument, takes: text}, {name: second, as: argument, takes: text, required: true}"), ""},
	{shaped, "an argument after one given many times", taking("{name: first, as: argument, takes: text, many: true}, {name: second, as: argument, takes: text}"), ""},
	{shaped, "an input declared twice", taking("{name: all, as: switch}, {name: all, as: switch}"), ""},
	{shaped, "an input owed by a call that is not written", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] = brick("image", "outline", "needs: [core/machine/machine]\n", "publishes:\n    calls: [images.list]\n    inputs: {images.list: [{name: all, as: switch, owed: true}]}\n")
	}, ""},
	{shaped, "a command that is a call and says what it takes", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, inputs: [{name: all, as: switch}]}", 1)
	}, ""},
	{shaped, "an extension whose input holds nothing", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, inputs: [{name: provider, as: argument}]", 1)
	}, ""},
	{shaped, "what a call acts on that is no name of a noun", taking("{name: name, as: argument, takes: text, subject: true}"), "A typed action has no target"},
	{shaped, "a call that acts on two things", taking("{name: first, as: argument, of: machines, required: true, subject: true}, {name: second, as: option, of: machines, subject: true}"), ""},
	{shaped, "a call that asks a name typed and does not say which", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "{machines.list: []}", "{machines.list: [{name: name, as: argument, of: machines, required: true}]}\n    names: [machines.list]", 1)
	}, "A confirmation does not know which name is typed"},
	{shaped, "a value of JSON that names no shape", taking("{name: input, as: option, takes: json}"), ""},
	{shaped, "a secret taken as a word of the command", taking("{name: token, as: argument, takes: secret}"), ""},
	{shaped, "a default given to what is required", taking("{name: lines, as: option, takes: number, required: true, default: '10'}"), ""},
	{shaped, "a default that is none of the words", taking("{name: state, as: option, among: [on, off], default: maybe}"), ""},
	{shaped, "an option never given with one the call does not take", taking("{name: all, as: switch, without: [none]}"), ""},
	{shaped, "a call that refuses with a failure nothing declares", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "refuses: {machines.list: []}", "refuses: {machines.list: [machines.lost]}", 1)
	}, "A call refuses with a failure nothing declares"},
	{shaped, "a text held to no grammar", taking("{name: label, as: option, takes: text}"), "A text is free"},
	{shaped, "a grammar nothing knows", taking("{name: label, as: option, takes: text, grammar: poem}"), ""},
	{shaped, "a grammar given to what is no text", taking("{name: lines, as: option, takes: number, grammar: name}"), ""},
	{shaped, "a name said free", taking("{name: name, as: argument, takes: text, grammar: free}"), ""},
}
