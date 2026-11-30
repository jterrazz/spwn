package skeleton_test

import (
	"strings"
)

var fixturesI14 = []fixture{
	{under, "the engine whose zone imports a space", func(f map[string]string) {
		f["core/engine/zone.yaml"] = zone("core/engine", strings.Replace(engineZone, "core/extension]", "core/extension, core/machine]", 1))
	}, "core/engine/zone.yaml: imports core/machine, the space machine: the engine names no brick of a space", "The zone of the engine imports a space"},
	{under, "the engine whose zone imports the primitives", func(f map[string]string) {
		f["core/engine/zone.yaml"] = zone("core/engine", strings.Replace(engineZone, "core/extension]", "core/extension, primitives]", 1))
	}, "core/engine/zone.yaml: imports primitives: the engine stands on the kernel and the APIs alone", ""},
	{under, "a core with no engine", func(f map[string]string) {
		delete(f, "core/engine/zone.yaml")
		f["product.yaml"] = strings.Replace(f["product.yaml"], "core/engine, ", "", 1)
	}, "product.yaml: core/engine is no zone: the core is the kernel, the two APIs, the engine and the three spaces", ""},
}
