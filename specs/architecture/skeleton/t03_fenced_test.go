package skeleton_test

var fixturesT03 = []fixture{
	{fenced, "the proof of an extension that runs a program", func(f map[string]string) {
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport (\n\t_ \"os/exec\"\n\t_ \"spwn.sh/extensions/accounts\"\n)\n"
	}, "A proof runs a real program"},
	{fenced, "the test of an adapter that opens the network", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files_test.go"] = "package files_test\n\nimport (\n\t_ \"net/http\"\n\t_ \"spwn.sh/primitives/board/specs/gatewaytest\"\n)\n"
	}, ""},
	{fenced, "a kit of a marked folder that dials", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/messages.go"] = "package gatewaytest\n\nimport _ \"net\"\n"
	}, ""},
	{fenced, "a listed proof that no longer runs the program", func(f map[string]string) {
		f["app/specs/home_test.go"] = "package specs_test\n"
	}, ""},
}
