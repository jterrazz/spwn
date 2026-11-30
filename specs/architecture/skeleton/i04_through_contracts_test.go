package skeleton_test

var fixturesI04 = []fixture{
	{contracts, "a brick that imports a neighbour's internal", func(f map[string]string) {
		f["core/agent/agent/internal/application/place.go"] = "package application\n\nimport _ \"spwn.sh/core/machine/machine/internal/application\"\n"
	}, "core/agent/agent/internal/application/place.go: imports core/machine/machine/internal/application: a brick reaches another through its contract alone", "A brick imports a neighbour's `internal`"},
	{contracts, "an import the declaration does not need", func(f map[string]string) {
		f["core/agent/agent/brick.yaml"] = brick("agent", "living", "needs: [core/kernel/call]\n")
	}, "core/agent/agent/internal/application/place.go: imports core/machine/machine, which core/agent/agent/brick.yaml does not need", ""},
	{contracts, "a brick that links another brick whole", func(f map[string]string) {
		f["core/machine/setting/composition.go"] = "package setting\n\nimport _ \"spwn.sh/core/machine/machine\"\n"
	}, "core/machine/setting/composition.go: imports the composition root of core/machine/machine", ""},
}
