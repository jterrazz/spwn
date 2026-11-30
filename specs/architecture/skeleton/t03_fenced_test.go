package skeleton_test

var fixturesT03 = []fixture{
	{fenced, "the proof of an extension that runs a program", func(f map[string]string) {
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport (\n\t_ \"os/exec\"\n\t_ \"spwn.sh/extensions/accounts\"\n)\n"
	}, "extensions/accounts/specs/accounts_test.go: imports os/exec: a proof reaches no real machine and no network; it runs on the fakes it is handed", "A proof runs a real program"},
	{fenced, "the test of an adapter that opens the network", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files_test.go"] = "package files_test\n\nimport (\n\t_ \"net/http\"\n\t_ \"spwn.sh/primitives/board/specs/gatewaytest\"\n)\n"
	}, "primitives/board/internal/infrastructure/files/files_test.go: imports net/http: a proof reaches no real machine and no network; it runs on the fakes it is handed", ""},
	{fenced, "a kit of a marked folder that dials", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/messages.go"] = "package gatewaytest\n\nimport _ \"net\"\n"
	}, "primitives/board/specs/gatewaytest/messages.go: imports net: a proof reaches no real machine and no network; it runs on the fakes it is handed", ""},
	{fenced, "a listed proof that no longer runs the program", func(f map[string]string) {
		f["app/specs/home_test.go"] = "package specs_test\n"
	}, "app/specs/home_test.go: listed as a proof that runs the built program, and imports none of os/exec, net, net/http: its line leaves the list", ""},
}
