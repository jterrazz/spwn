package skeleton_test

const secretUnit = "package secret\n\ntype Token string\n"

var fixturesE05 = []fixture{
	{"a secret is never printed", "a secret formatted into a sentence", func(f map[string]string) {
		f["core/kernel/secret/secret.go"] = secretUnit
		f["core/machine/machine/internal/application/sign.go"] = "package application\n\nimport (\n\t\"fmt\"\n\n\t\"spwn.sh/core/kernel/secret\"\n)\n\nfunc show(t secret.Token) string {\n\treturn fmt.Sprint(t)\n}\n"
	}, ""},
	{"a secret is never printed", "a secret handed to a log", func(f map[string]string) {
		f["core/kernel/secret/secret.go"] = secretUnit
		f["core/machine/machine/internal/application/log.go"] = "package application\n\nimport (\n\t\"log\"\n\n\t\"spwn.sh/core/kernel/secret\"\n)\n\nfunc say(t *secret.Token) {\n\tlog.Println(\"signed in\", t)\n}\n"
	}, ""},
	{"a secret is never printed", "a struct that holds a secret formatted whole", func(f map[string]string) {
		f["core/kernel/secret/secret.go"] = secretUnit
		f["core/machine/machine/internal/application/holds.go"] = "package application\n\nimport (\n\t\"fmt\"\n\n\t\"spwn.sh/core/kernel/secret\"\n)\n\ntype signin struct {\n\tName  string\n\tToken secret.Token\n}\n\nfunc show(s signin) string {\n\treturn fmt.Sprintf(\"%v\", s)\n}\n"
	}, ""},
	{"a secret is never printed", "a secret handed to the method of a logger", func(f map[string]string) {
		f["core/kernel/secret/secret.go"] = secretUnit
		f["core/machine/machine/internal/application/logged.go"] = "package application\n\nimport (\n\t\"log/slog\"\n\n\t\"spwn.sh/core/kernel/secret\"\n)\n\nfunc say(logger *slog.Logger, t secret.Token) {\n\tlogger.Info(\"signed in\", \"token\", t)\n}\n"
	}, ""},
	{"a secret is never printed", "a secret handed to the method of a test", func(f map[string]string) {
		f["core/kernel/secret/secret.go"] = secretUnit
		f["core/machine/machine/internal/application/tested_test.go"] = "package application_test\n\nimport (\n\t\"testing\"\n\n\t\"spwn.sh/core/kernel/secret\"\n)\n\nfunc TestShows(t *testing.T, s secret.Token) {\n\tt.Logf(\"%s\", s)\n}\n"
	}, ""},
}
