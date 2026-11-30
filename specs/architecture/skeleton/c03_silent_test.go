package skeleton_test

import (
	"strings"
)

var fixturesC03 = []fixture{
	{silent, "a page that says the word the Agent space gave up", func(f map[string]string) {
		f["core/agent/README.md"] += "\nAn agent works in one of its rooms.\n"
	}, `core/agent/README.md: says "rooms", and the skeleton never points back`, ""},
	{silent, "a page that says the word the Agent space gave up, in the singular", func(f map[string]string) {
		f["core/agent/README.md"] += "\nAn agent works in its room.\n"
	}, `core/agent/README.md: says "room", a word the product gave up`, ""},
	{silent, "a declaration that says the other word the Agent space gave up", func(f map[string]string) {
		f["core/os/project/brick.yaml"] = strings.Replace(f["core/os/project/brick.yaml"], "It is project.", "It is the world of a project.", 1)
	}, `core/os/project/brick.yaml: says "world", a word the product gave up`, ""},
	{silent, "a brick named with a word the product gave up", func(f map[string]string) {
		f["core/agent/world/README.md"] = outlined("world", "It is here.")
	}, "core/agent/world/README.md: is under a folder named `world`, a word the product gave up", ""},
	{silent, "a declaration that says where its code comes from", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] += "# migrated from the old tree\n"
	}, `primitives/flow/brick.yaml: says "migrated"`, ""},
	{silent, "a comment that says the old word", func(f map[string]string) {
		f["core/kernel/call/call.go"] += "// the legacy way\n"
	}, `core/kernel/call/call.go: says "legacy"`, ""},
	{silent, "a README of the root that points to what is replaced", func(f map[string]string) {
		f["README.md"] += "\nThe old code is in `__legacy__/`.\n"
	}, "README.md: names __legacy__: nothing outside the folder of what is replaced imports it or points to it", "A page points back to what is replaced"},
	{silent, "a page of the manual that points to what is replaced", func(f map[string]string) {
		f["docs/README.md"] += "\nSee __legacy__/MIGRATION.md.\n"
	}, "docs/README.md: names __legacy__", ""},
	{silent, "a brick that reads a file of what is replaced", func(f map[string]string) {
		f["primitives/board/composition.go"] += "\nconst old = \"../../__legacy__/catalog\"\n"
	}, "primitives/board/composition.go: names __legacy__", ""},
	{silent, "a page that says a noun the Agent space gave up, in the singular", func(f map[string]string) {
		f["core/agent/README.md"] += "\nAn agent works in a room.\n"
	}, `core/agent/README.md: says "room", a noun the Agent space gave up`, ""},
	{silent, "a page that types a command the command line gave up", func(f map[string]string) {
		f["core/agent/README.md"] += "\nRun `spwn help` to read them.\n"
	}, "core/agent/README.md: says `spwn help`, a command the command line gave up", ""},
	{silent, "a page that says the old name of the program, in the plural", func(f map[string]string) {
		f["core/agent/README.md"] += "\nTwo stations ran.\n"
	}, `core/agent/README.md: says "stations", and the skeleton never points back`, ""},
}
