package skeleton_test

import (
	"strings"
)

var fixturesI13 = []fixture{
	{spaces, "the Machine space that leans on the Agent space", func(f map[string]string) {
		f["core/machine/zone.yaml"] = zone("core/machine", "imports: [core/kernel, core/extension, core/agent]\n", "space: machine\n")
	}, "The Machine space leans on the Agent space"},
	{spaces, "the Agent space that leans on the OS space", func(f map[string]string) {
		f["core/agent/zone.yaml"] = zone("core/agent", "imports: [core/kernel, core/extension, core/machine, core/os]\n", "space: agent\n")
	}, ""},
	{spaces, "the API of extensions that imports a space", func(f map[string]string) {
		f["core/extension/zone.yaml"] = strings.Replace(f["core/extension/zone.yaml"], "imports: [core/kernel]", "imports: [core/kernel, core/machine]", 1)
	}, "An API imports a space"},
	{spaces, "the kernel that imports a space", func(f map[string]string) {
		f["core/kernel/zone.yaml"] = zone("core/kernel", "imports: [core/agent]\n")
	}, ""},
	{spaces, "the primitives, which the OS space composes, that import a space", func(f map[string]string) {
		f["primitives/zone.yaml"] = zone("primitives", "imports: [core/kernel, core/machine]\n", "standalone: true\n")
	}, ""},
	{spaces, "a space the product does not have", func(f map[string]string) {
		f["core/agent/zone.yaml"] = zone("core/agent", "imports: [core/kernel, core/extension, core/machine]\n", "space: cloud\n")
	}, ""},
	{spaces, "a space that is lost", func(f map[string]string) {
		f["core/os/zone.yaml"] = zone("core/os", strings.Replace(osZone, "space: os\n", "", 1))
	}, "A space is lost"},
	{spaces, "the project brick that needs a brick of the Agent space", func(f map[string]string) {
		f["core/os/project/brick.yaml"] = brick("project", "outline", "needs: [core/agent/agent]\n")
	}, ""},
	{spaces, "the project brick that imports the Agent space", func(f map[string]string) {
		f["core/os/project/composition.go"] = "package project\n\nimport _ \"spwn.sh/core/agent/agent/contract\"\n"
	}, ""},
	{spaces, "the project brick that names the agents' folder", func(f map[string]string) {
		f["core/os/project/internal/domain/project.go"] = "package domain\n\nfunc Entry(agent string) string { return \"agents/\" + agent + \".yaml\" }\n"
	}, ""},
	{spaces, "the project brick that writes into a new project's agents' folder", func(f map[string]string) {
		f["core/os/project/README.md"] = "# project\n\nA new project holds web/agents/neo.yaml.\n"
	}, ""},
	{spaces, "the project brick that lists the agents' folder by its word", func(f map[string]string) {
		f["core/os/project/internal/domain/project.go"] = "package domain\n\nconst Agents = \"agents\"\n"
	}, ""},
	{spaces, "the project brick that reads an agent's prompt", func(f map[string]string) {
		f["core/os/project/contract/projects.go"] = "package contract\n\nconst Prompt = \"SOUL.md\"\n"
	}, ""},
	{spaces, "a space outside the folder of its name", func(f map[string]string) {
		f["core/os/zone.yaml"] = zone("core/os", strings.Replace(osZone, "space: os\n", "", 1))
		f["primitives/zone.yaml"] = zone("primitives", "imports: [core/kernel]\n", "standalone: true\n", "space: os\n")
	}, ""},
}
