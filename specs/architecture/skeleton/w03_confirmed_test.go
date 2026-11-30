package skeleton_test

var fixturesW03 = []fixture{
	{"a destructive call declares its confirmation", "a call that deletes and states nothing lost", func(f map[string]string) {
		f["core/machine/machine/contract/delete.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/call\"\n\nvar Delete = call.Declaration[In, Out]{Name: \"machines.delete\"}\n"
	}, ""},
	{"a destructive call declares its confirmation", "a call that resets and states nothing lost", func(f map[string]string) {
		f["core/machine/machine/contract/reset.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/call\"\n\nvar Reset = call.Declaration[In]{Name: \"memory.reset\"}\n"
	}, ""},
}
