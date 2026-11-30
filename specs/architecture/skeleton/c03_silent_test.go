package skeleton_test

import (
	"strings"
)

var fixturesC03 = []fixture{
	{silent, "a page that says the word the Agent space gave up", func(f map[string]string) {
		f["core/agent/README.md"] += "\nAn agent works in one of its rooms.\n"
	}, ""},
	{silent, "a page that says the word the Agent space gave up, in the singular", func(f map[string]string) {
		f["core/agent/README.md"] += "\nAn agent works in its room.\n"
	}, ""},
	{silent, "a declaration that says the other word the Agent space gave up", func(f map[string]string) {
		f["core/os/project/brick.yaml"] = strings.Replace(f["core/os/project/brick.yaml"], "It is project.", "It is the world of a project.", 1)
	}, ""},
	{silent, "a brick named with a word the product gave up", func(f map[string]string) {
		f["core/agent/world/README.md"] = outlined("world", "It is here.")
	}, ""},
	{silent, "a declaration that says where its code comes from", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] += "# migrated from the old tree\n"
	}, ""},
	{silent, "a comment that says the old word", func(f map[string]string) {
		f["core/kernel/call/call.go"] += "// the legacy way\n"
	}, ""},
	{silent, "a part of the measure beside its records that says the old word", func(f map[string]string) {
		f["app/desktop/specs/website/measure/__setup__/probe.ts"] = "export const shown = '2 worlds running';\n"
	}, ""},
	{silent, "a README of the root that points to what is replaced", func(f map[string]string) {
		f["README.md"] += "\nThe old code is in `__legacy__/`.\n"
	}, "A page points back to what is replaced"},
	{silent, "a page of the manual that points to what is replaced", func(f map[string]string) {
		f["docs/README.md"] += "\nSee __legacy__/MIGRATION.md.\n"
	}, ""},
	{silent, "a brick that reads a file of what is replaced", func(f map[string]string) {
		f["primitives/board/composition.go"] += "\nconst old = \"../../__legacy__/catalog\"\n"
	}, ""},
	{silent, "a page that says a noun the Agent space gave up, in the singular", func(f map[string]string) {
		f["core/agent/README.md"] += "\nAn agent works in a room.\n"
	}, ""},
	{silent, "a page that types a command the command line gave up", func(f map[string]string) {
		f["core/agent/README.md"] += "\nRun `spwn help` to read them.\n"
	}, ""},
	{silent, "a page that says the old name of the program, in the plural", func(f map[string]string) {
		f["core/agent/README.md"] += "\nTwo stations ran.\n"
	}, ""},
	{silent, "the adapter `replaced`, which says the old name it runs, and an old word after it", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/replaced/host.go"] = "package replaced\n\nvar list = []string{\"station\", \"machines\"}\n\nvar note = \"the legacy list\"\n"
	}, ""},
}
