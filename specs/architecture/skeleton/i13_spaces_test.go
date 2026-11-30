package skeleton_test

import (
	"strings"
)

var fixturesI13 = []fixture{
	{spaces, "the Machine space that leans on the Agent space", func(f map[string]string) {
		f["core/machine/zone.yaml"] = zone("core/machine", "imports: [core/kernel, core/extension, core/agent]\n", "space: machine\n")
	}, "core/machine/zone.yaml: imports core/agent: the spaces lean one way, machine <- agent <- os, and the space machine never leans on the space agent", "The Machine space leans on the Agent space"},
	{spaces, "the Agent space that leans on the OS space", func(f map[string]string) {
		f["core/agent/zone.yaml"] = zone("core/agent", "imports: [core/kernel, core/extension, core/machine, core/os]\n", "space: agent\n")
	}, "core/agent/zone.yaml: imports core/os: the spaces lean one way, machine <- agent <- os, and the space agent never leans on the space os", ""},
	{spaces, "the API of extensions that imports a space", func(f map[string]string) {
		f["core/extension/zone.yaml"] = strings.Replace(f["core/extension/zone.yaml"], "imports: [core/kernel]", "imports: [core/kernel, core/machine]", 1)
	}, "core/extension/zone.yaml: imports core/machine, a space: what a space stands on, the kernel, an API or a zone a space imports, imports no space", "An API imports a space"},
	{spaces, "the kernel that imports a space", func(f map[string]string) {
		f["core/kernel/zone.yaml"] = zone("core/kernel", "imports: [core/agent]\n")
	}, "core/kernel/zone.yaml: imports core/agent, a space", ""},
	{spaces, "the primitives, which the OS space composes, that import a space", func(f map[string]string) {
		f["primitives/zone.yaml"] = zone("primitives", "imports: [core/kernel, core/machine]\n", "standalone: true\n")
	}, "primitives/zone.yaml: imports core/machine, a space", ""},
	{spaces, "a space the product does not have", func(f map[string]string) {
		f["core/agent/zone.yaml"] = zone("core/agent", "imports: [core/kernel, core/extension, core/machine]\n", "space: cloud\n")
	}, `core/agent/zone.yaml: space "cloud" is not one of [machine agent os]`, ""},
	{spaces, "a space that is lost", func(f map[string]string) {
		f["core/os/zone.yaml"] = zone("core/os", strings.Replace(osZone, "space: os\n", "", 1))
	}, "product.yaml: the space os is no zone", "A space is lost"},
	{spaces, "a space outside the folder of its name", func(f map[string]string) {
		f["core/os/zone.yaml"] = zone("core/os", strings.Replace(osZone, "space: os\n", "", 1))
		f["primitives/zone.yaml"] = zone("primitives", "imports: [core/kernel]\n", "standalone: true\n", "space: os\n")
	}, "primitives/zone.yaml: the space os lives in core/os", ""},
}
