package skeleton_test

import "strings"

const pathed = "a far call that takes a path says which of its inputs is one of this Mac"

var fixturesL21 = []fixture{
	{pathed, "a far call that takes a path of this Mac and declares no Here", func(f map[string]string) {
		f["primitives/board/brick.yaml"] = strings.Replace(f["primitives/board/brick.yaml"], "inputs: {board.post: []}", "inputs: {board.post: [{name: project, as: option, takes: path}]}", 1) + "    far: [board.post]\n"
	}, "A paired Mac names a folder of the Mac that answers"},
	{pathed, "a call said to name a path of this Mac that is not far", func(f map[string]string) {
		f[machineBrick] += "    here: [machines.list]\n"
	}, ""},
	{pathed, "an extension's far call that takes a folder and no written reason", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "{call: accounts.list, on: machine, bare: true, refuses: []}", "{call: accounts.list, on: machine, bare: true, far: true, inputs: [{name: folder, as: option, takes: path}], refuses: []}", 1)
	}, ""},
	{pathed, "a written reason for a call that is not far", func(f map[string]string) {
		f["core/os/project/brick.yaml"] = brick("project", "outline", "publishes:\n    calls: [projects.show]\n")
	}, ""},
}
