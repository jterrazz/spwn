package skeleton_test

var fixturesE02 = []fixture{
	{"a code is declared once", "two modes that share a code", func(f map[string]string) {
		f["core/machine/machine/contract/twice.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/failure\"\n\nvar One = failure.Mode{Code: \"machine.same\", When: \"a\", Repair: \"b\"}\n\nvar Two = failure.Mode{Code: \"machine.same\", When: \"a\", Repair: \"b\"}\n"
	}, ""},
	{"a code is declared once", "a code spelled outside its declaration", func(f map[string]string) {
		f["core/machine/machine/contract/spelled.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/failure\"\n\nvar One = failure.Mode{Code: \"machine.one\", When: \"a\", Repair: \"b\"}\n\nconst again = \"machine.one\"\n"
	}, ""},
}
