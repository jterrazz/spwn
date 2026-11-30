package skeleton_test

import (
	"strings"
)

var fixturesL01 = []fixture{
	{commanded, "a command that maps to a call no brick declares", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: machines stop, group: machine}\n"
	}, "A command has no call"},
	{commanded, "a call no command reaches", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "    - {name: board post, group: os}\n", "", 1)
	}, "A call has no command"},
	{commanded, "a call that keeps the singular of its brick", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] = brick("machine", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [machine.list]\n")
	}, "A call is not named as its command"},
	{commanded, "a command that is no call and does not say why", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, ", because: 'It starts the app.'", "", 1)
	}, ""},
	{commanded, "an exception that says no reason", func(f map[string]string) {
		f["primitives/board/brick.yaml"] = brick("board", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [board.post, board.read]\n")
		f["app/cli/commands.yaml"] += "    - {name: overview, group: spwn}\nexceptions:\n    - {command: overview, call: board.read}\n"
	}, "A command is renamed with no reason"},
	{commanded, "an exception that excepts nothing", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "exceptions:\n    - {command: machines list, call: machines.list, because: 'It lists them.'}\n"
	}, ""},
	{commanded, "an exception for a call a command already is", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: overview, group: spwn}\nexceptions:\n    - {command: overview, call: board.post, because: 'It reads the board.'}\n"
	}, ""},
	{commanded, "a command that also asks a call nobody declares", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, also: [machines.watch]}", 1)
	}, ""},
	{commanded, "the help as a command", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: help, group: spwn, because: 'It lists the commands.'}\n"
	}, "The command line says a retired word"},
	{commanded, "a noun the Agent space no longer says", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: rooms list, group: agent, because: 'It lists them.'}\n"
	}, ""},
	{commanded, "what a program runs, listed in the help", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: internal engine, group: spwn, because: 'It holds the core.'}\n"
	}, ""},
	{commanded, "a hidden command that is a call of the engine", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: internal engine, group: internal, because: 'It holds the core.', also: [machines.list]}\n"
	}, "A hidden command is a call"},
	{commanded, "a hidden command that says no reason", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: internal engine, group: internal}\n"
	}, ""},
	{commanded, "an outline that owes a call", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] = brick("image", "outline", "needs: [core/machine/machine]\n", "publishes:\n    owed: [image.list]\n")
	}, ""},
	{commanded, "a call excused from a command that one reaches", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    uncommanded:\n        machines.list: 'the desktop app'\n"
	}, ""},
	{commanded, "a command that also asks a call of another noun", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, also: [board.post]}", 1)
	}, "A command reaches into another noun"},
	{commanded, "a command that asks a call of another noun and does not say why", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, asks: {board.post: ''}}", 1)
	}, ""},
}
