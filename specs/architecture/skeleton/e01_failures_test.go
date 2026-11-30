package skeleton_test

var fixturesE01 = []fixture{
	{"a failure is its unit's own and says its repair", "a code that opens with another unit", func(f map[string]string) {
		f["core/machine/machine/contract/foreign.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/failure\"\n\nvar Foreign = failure.Mode{Code: \"engine.gone\", Type: failure.Failed, When: \"it is gone\", Repair: \"bring it back\"}\n"
	}, ""},
	{"a failure is its unit's own and says its repair", "a code that opens with the noun of another unit's calls", func(f map[string]string) {
		f["core/machine/machine/contract/foreign.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/failure\"\n\nvar Foreign = failure.Mode{Code: \"settings.gone\", Type: failure.Failed, When: \"it is gone\", Repair: \"bring it back\"}\n"
	}, ""},
	{"a failure is its unit's own and says its repair", "a failure that says no repair", func(f map[string]string) {
		f["core/machine/machine/contract/silent.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/failure\"\n\nvar Silent = failure.Mode{Code: \"machine.silent\", Type: failure.Failed, When: \"it is quiet\"}\n"
	}, ""},
	{"a failure is its unit's own and says its repair", "a failure that says no sentence", func(f map[string]string) {
		f["core/machine/machine/contract/mute.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/failure\"\n\nvar Mute = failure.Mode{Code: \"machine.mute\", Type: failure.Failed, Repair: \"ask again\"}\n"
	}, ""},
}
