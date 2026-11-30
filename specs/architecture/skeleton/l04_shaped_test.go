package skeleton_test

import (
	"strings"
)

var fixturesL04 = []fixture{
	{shaped, "a call that does not say what it takes", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "    inputs: {machines.list: []}\n", "", 1)
	}, "core/machine/machine/brick.yaml: declares machines.list and not what it takes", "A call does not say what it takes"},
	{shaped, "the inputs of a call the brick does not declare", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "{machines.list: []}", "{machines.list: [], machines.fly: []}", 1)
	}, "core/machine/machine/brick.yaml: says what machines.fly takes, and does not declare it", ""},
	{shaped, "an input that does not say where it is written", taking("{name: name, of: machines}"),
		"core/machine/machine/brick.yaml: machines.list does not say where `name` is written", ""},
	{shaped, "an option a mark offers, declared as an input", taking("{name: plan, as: switch}"),
		"core/machine/machine/brick.yaml: machines.list declares `--plan`, which a mark of the call offers or every command takes", "A call declares an option that is machinery"},
	{shaped, "an input that does not say what it holds", taking("{name: name, as: argument}"),
		"core/machine/machine/brick.yaml: machines.list does not say what `name` holds", "An input holds nothing a field can be drawn from"},
	{shaped, "an input of a kind nothing knows", taking("{name: size, as: option, takes: bytes}"),
		"core/machine/machine/brick.yaml: machines.list says `size` takes \"bytes\"", ""},
	{shaped, "a name of a noun the program does not list", taking("{name: agent, as: argument, of: agents}"),
		"core/machine/machine/brick.yaml: machines.list says `agent` is a name of `agents`, and nothing declares the call agents.list", "An input names a thing nothing lists"},
	{shaped, "a switch that holds a value", taking("{name: all, as: switch, takes: text}"),
		"core/machine/machine/brick.yaml: machines.list says the switch `all` holds a value", ""},
	{shaped, "a required argument after one that is not", taking("{name: first, as: argument, takes: text}, {name: second, as: argument, takes: text, required: true}"),
		"core/machine/machine/brick.yaml: machines.list requires the argument `second` after one it does not require", ""},
	{shaped, "an argument after one given many times", taking("{name: first, as: argument, takes: text, many: true}, {name: second, as: argument, takes: text}"),
		"core/machine/machine/brick.yaml: machines.list places the argument `second` after one given many times", ""},
	{shaped, "an input declared twice", taking("{name: all, as: switch}, {name: all, as: switch}"),
		"core/machine/machine/brick.yaml: machines.list takes `all` twice", ""},
	{shaped, "an input owed by a call that is not written", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] = brick("image", "outline", "needs: [core/machine/machine]\n", "publishes:\n    calls: [images.list]\n    inputs: {images.list: [{name: all, as: switch, owed: true}]}\n")
	}, "core/machine/image/brick.yaml: images.list owes the input `all`, and the call itself is not written", ""},
	{shaped, "a command that is a call and says what it takes", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, inputs: [{name: all, as: switch}]}", 1)
	}, "app/cli/commands.yaml: `machines list` says what it takes, and it is a call", ""},
	{shaped, "an extension whose input holds nothing", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, inputs: [{name: provider, as: argument}]", 1)
	}, "extensions/accounts/extension.yaml: accounts.list does not say what `provider` holds", ""},
	{shaped, "what a call acts on that is no name of a noun", taking("{name: name, as: argument, takes: text, subject: true}"),
		"core/machine/machine/brick.yaml: machines.list says `name` is what it acts on, and it is no name of a noun", "A typed action has no target"},
	{shaped, "a call that acts on two things", taking("{name: first, as: argument, of: machines, required: true, subject: true}, {name: second, as: option, of: machines, subject: true}"),
		"core/machine/machine/brick.yaml: machines.list says it acts on `first` and on `second`", ""},
	{shaped, "a call that asks a name typed and does not say which", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "{machines.list: []}", "{machines.list: [{name: name, as: argument, of: machines, required: true}]}\n    names: [machines.list]", 1)
	}, "core/machine/machine/brick.yaml: machines.list asks a name typed before it runs, and does not say which input it is", "A confirmation does not know which name is typed"},
	{shaped, "a value of JSON that names no shape", taking("{name: input, as: option, takes: json}"),
		"core/machine/machine/brick.yaml: machines.list says `input` takes json and does not name its shape", ""},
	{shaped, "a secret taken as a word of the command", taking("{name: token, as: argument, takes: secret}"),
		"core/machine/machine/brick.yaml: machines.list takes the secret `token` as a word of the command", ""},
	{shaped, "a default given to what is required", taking("{name: lines, as: option, takes: number, required: true, default: '10'}"),
		"core/machine/machine/brick.yaml: machines.list gives a default to `lines`", ""},
	{shaped, "a default that is none of the words", taking("{name: state, as: option, among: [on, off], default: maybe}"),
		"core/machine/machine/brick.yaml: machines.list gives `state` the default \"maybe\"", ""},
	{shaped, "an option never given with one the call does not take", taking("{name: all, as: switch, without: [none]}"),
		"core/machine/machine/brick.yaml: machines.list says `all` is never given with `none`", ""},
	{shaped, "a call that refuses with a failure nothing declares", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "refuses: {machines.list: []}", "refuses: {machines.list: [machines.lost]}", 1)
	}, "core/machine/machine/brick.yaml: says machines.list refuses with machines.lost, which is no failure a unit declares", "A call refuses with a failure nothing declares"},
	{shaped, "a text held to no grammar", taking("{name: label, as: option, takes: text}"),
		"core/machine/machine/brick.yaml: machines.list says `label` takes text and not what the text is held to", "A text is free"},
	{shaped, "a grammar nothing knows", taking("{name: label, as: option, takes: text, grammar: poem}"),
		"core/machine/machine/brick.yaml: machines.list holds `label` to the grammar \"poem\"", ""},
	{shaped, "a grammar given to what is no text", taking("{name: lines, as: option, takes: number, grammar: name}"),
		"core/machine/machine/brick.yaml: machines.list gives `lines` a grammar, and it takes no text", ""},
	{shaped, "a name said free", taking("{name: name, as: argument, takes: text, grammar: free}"),
		"core/machine/machine/brick.yaml: machines.list holds `name` to the grammar free: an input of that name is held to `name`", ""},
}
