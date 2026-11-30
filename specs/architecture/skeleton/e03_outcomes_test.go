package skeleton_test

var fixturesE03 = []fixture{
	{"every declared outcome has a spec", "a call that declares a failure no spec ends in", func(f map[string]string) {
		f["core/machine/machine/contract/gone.go"] = "package contract\n\nimport (\n\t\"spwn.sh/core/kernel/call\"\n\t\"spwn.sh/core/kernel/failure\"\n)\n\nvar Gone = failure.Mode{Code: \"machine.gone\", When: \"a\", Repair: \"b\"}\n\nvar Show = call.Declaration[In, Out]{Name: \"machines.show\", Errors: []failure.Mode{Gone}}\n"
	}, ""},
}
