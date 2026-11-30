package skeleton_test

var fixturesF08 = []fixture{
	{typed, "a proof that hands its machine what a program prints", func(f map[string]string) {
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport (\n\t\"testing\"\n\n\t\"spwn.sh/core/engine/specs/extensiontest\"\n\t\"spwn.sh/extensions/accounts\"\n)\n\nfunc TestA(t *testing.T) {\n\textensiontest.NewMachine(\"dev\", accounts.Extension()).Answer(\"ada\\n\", 0, \"gh\", \"api\", \"user\")\n}\n"
	}, "A test types what a system answers"},
	{typed, "a listed proof that hands no answer", func(f map[string]string) {
		f["specs/systems/typed.txt"] = "extensions/accounts/specs/accounts_test.go: S3-09: gh\n"
	}, ""},
	{typed, "a listed file that is no proof of the kit", func(f map[string]string) {
		f["specs/systems/typed.txt"] = "extensions/gone/specs/gone_test.go: S3-09: gh\n"
	}, ""},
	{typed, "a line that says no program and a line written twice", func(f map[string]string) {
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport (\n\t\"testing\"\n\n\t\"spwn.sh/core/engine/specs/extensiontest\"\n)\n\nfunc TestA(t *testing.T) {\n\textensiontest.NewMachine(\"dev\", nil).Answer(\"\", 0, \"gh\")\n}\n"
		f["specs/systems/typed.txt"] = "extensions/accounts/specs/accounts_test.go: S3-09\nextensions/accounts/specs/accounts_test.go: S3-09: gh\nextensions/accounts/specs/accounts_test.go: S3-09: gh\n"
	}, ""},
	{typed, "a line that names no lot to owe its models", func(f map[string]string) {
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport (\n\t\"testing\"\n\n\t\"spwn.sh/core/engine/specs/extensiontest\"\n)\n\nfunc TestA(t *testing.T) {\n\textensiontest.NewMachine(\"dev\", nil).Answer(\"\", 0, \"gh\")\n}\n"
		f["specs/systems/typed.txt"] = "extensions/accounts/specs/accounts_test.go: gh\n"
	}, ""},
}
