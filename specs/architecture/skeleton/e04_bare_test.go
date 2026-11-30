package skeleton_test

var fixturesE04 = []fixture{
	{"no bare error crosses a contract", "an application that returns errors.New", func(f map[string]string) {
		f["core/machine/machine/internal/application/plain.go"] = "package application\n\nimport \"errors\"\n\nfunc start() error {\n\treturn errors.New(\"it did not start\")\n}\n"
	}, ""},
	{"no bare error crosses a contract", "a contract that returns fmt.Errorf", func(f map[string]string) {
		f["core/machine/machine/contract/wrapped.go"] = "package contract\n\nimport \"fmt\"\n\nfunc read(cause error) error {\n\treturn fmt.Errorf(\"read: %w\", cause)\n}\n"
	}, ""},
}
