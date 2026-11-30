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
}
