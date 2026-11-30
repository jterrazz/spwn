package skeleton_test

import (
	"strings"
)

var fixturesL01 = []fixture{
	{commanded, "a command that maps to a call no brick declares", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: machines stop, group: machine}\n"
	}, "app/cli/commands.yaml: `machines stop` is the call machines.stop, which no brick declares", "A command has no call"},
	{commanded, "a call no command reaches", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "    - {name: board post, group: os}\n", "", 1)
	}, "primitives/board/brick.yaml: declares board.post, and no command of app/cli/commands.yaml is `board post`", "A call has no command"},
	{commanded, "a call that keeps the singular of its brick", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] = brick("machine", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [machine.list]\n")
	}, "core/machine/machine/brick.yaml: declares machine.list, and no command of app/cli/commands.yaml is `machine list`", "A call is not named as its command"},
	{commanded, "a command that is no call and does not say why", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, ", because: 'It starts the app.'", "", 1)
	}, "app/cli/commands.yaml: `open` is the call engine.open, which no brick declares: declare it, except it with its reason, or say under `because` why it is no call", ""},
	{commanded, "an exception that says no reason", func(f map[string]string) {
		f["primitives/board/brick.yaml"] = brick("board", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [board.post, board.read]\n")
		f["app/cli/commands.yaml"] += "    - {name: overview, group: spwn}\nexceptions:\n    - {command: overview, call: board.read}\n"
	}, "app/cli/commands.yaml: excepts `overview` as board.read and does not say why", "A command is renamed with no reason"},
	{commanded, "an exception that excepts nothing", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "exceptions:\n    - {command: machines list, call: machines.list, because: 'It lists them.'}\n"
	}, "app/cli/commands.yaml: excepts `machines list` as machines.list, the name it has already", ""},
	{commanded, "an exception for a call a command already is", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: overview, group: spwn}\nexceptions:\n    - {command: overview, call: board.post, because: 'It reads the board.'}\n"
	}, "app/cli/commands.yaml: excepts `overview` as board.post, which `board post` is already", ""},
	{commanded, "a command that also asks a call nobody declares", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, also: [machines.watch]}", 1)
	}, "app/cli/commands.yaml: `machines list` also asks machines.watch, which no brick declares", ""},
	{commanded, "the help as a command", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: help, group: spwn, because: 'It lists the commands.'}\n"
	}, "app/cli/commands.yaml: `help` is a word the command line no longer says", "The command line says a retired word"},
	{commanded, "a noun the Agent space no longer says", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: rooms list, group: agent, because: 'It lists them.'}\n"
	}, "app/cli/commands.yaml: `rooms list` is a word the command line no longer says", ""},
	{commanded, "what a program runs, listed in the help", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: internal engine, group: spwn, because: 'It holds the core.'}\n"
	}, "app/cli/commands.yaml: `internal engine`: what a program runs and no person types is under the one noun `internal`, in the group of that name", ""},
	{commanded, "a hidden command that is a call of the engine", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: internal engine, group: internal, because: 'It holds the core.', also: [machines.list]}\n"
	}, "app/cli/commands.yaml: `internal engine` asks a call: a hidden command starts a process and is no call of the engine", "A hidden command is a call"},
	{commanded, "a hidden command that says no reason", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: internal engine, group: internal}\n"
	}, "app/cli/commands.yaml: `internal engine` asks a call: a hidden command starts a process and is no call of the engine", ""},
	{commanded, "an outline that owes a call", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] = brick("image", "outline", "needs: [core/machine/machine]\n", "publishes:\n    owed: [image.list]\n")
	}, "core/machine/image/brick.yaml: owes image.list: an outline says every call it will give under `calls`", ""},
	{commanded, "a call excused from a command that one reaches", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    uncommanded:\n        machines.list: 'the desktop app'\n"
	}, "core/machine/machine/brick.yaml: says no command reaches machines.list, and one does", ""},
	{commanded, "a command that also asks a call of another noun", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, also: [board.post]}", 1)
	}, "app/cli/commands.yaml: `machines list` also asks board.post, a call of another noun", "A command reaches into another noun"},
	{commanded, "a command that asks a call of another noun and does not say why", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, asks: {board.post: ''}}", 1)
	}, "app/cli/commands.yaml: `machines list` asks board.post, a call of another noun, and does not say why", ""},
}
