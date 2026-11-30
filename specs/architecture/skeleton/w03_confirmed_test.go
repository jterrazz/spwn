package skeleton_test

var fixturesW03 = []fixture{
	{"a destructive call declares its confirmation", "a call that deletes and states nothing lost", func(f map[string]string) {
		f["core/machine/machine/contract/delete.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/call\"\n\nvar Delete = call.Declaration[In, Out]{Name: \"machines.delete\"}\n"
	}, ""},
	{"a destructive call declares its confirmation", "a call that resets and states nothing lost", func(f map[string]string) {
		f["core/machine/machine/contract/reset.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/call\"\n\nvar Reset = call.Declaration[In]{Name: \"memory.reset\"}\n"
	}, ""},
	{"a destructive call declares its confirmation", "a call that forgets and confirms nothing", func(f map[string]string) {
		f["core/machine/machine/contract/forget.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/call\"\n\nvar Forget = call.Declaration[In, Out]{Name: \"machines.forget\", Confirm: nil}\n"
	}, ""},
	{"a destructive call declares its confirmation", "a call whose confirmation answers no kernel action", func(f map[string]string) {
		f["core/machine/machine/contract/wipe.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/call\"\n\nvar Wipe = call.Declaration[In, Out]{Name: \"machines.wipe\", Confirm: func(in In) string { return \"all\" }}\n"
	}, ""},
}
