package skeleton_test

var fixturesE03 = []fixture{
	{"every declared outcome has a spec", "a call that declares a failure no spec ends in", func(f map[string]string) {
		f["core/machine/machine/contract/gone.go"] = "package contract\n\nimport (\n\t\"spwn.sh/core/kernel/call\"\n\t\"spwn.sh/core/kernel/failure\"\n)\n\nvar Gone = failure.Mode{Code: \"machine.gone\", When: \"a\", Repair: \"b\"}\n\nvar Show = call.Declaration[In, Out]{Name: \"machines.show\", Errors: []failure.Mode{Gone}}\n"
	}, ""},
	{"every declared outcome has a spec", "a code a spec only says in a comment and a constant", func(f map[string]string) {
		f["core/machine/machine/contract/gone.go"] = "package contract\n\nimport (\n\t\"spwn.sh/core/kernel/call\"\n\t\"spwn.sh/core/kernel/failure\"\n)\n\nvar Gone = failure.Mode{Code: \"machine.gone\", When: \"a\", Repair: \"b\"}\n\nvar Show = call.Declaration[In, Out]{Name: \"machines.show\", Errors: []failure.Mode{Gone}}\n"
		f["core/machine/machine/specs/note_test.go"] = "package specs_test\n\n// machine.gone is raised by the call.\nconst note = \"machine.gone\"\n"
	}, ""},
}
