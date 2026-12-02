package skeleton_test

var fixturesT01 = []fixture{
	{"no proof reads or names the owner's home", "a proof that asks for the home of the person", func(f map[string]string) {
		f["primitives/board/internal/domain/home_test.go"] = "package domain_test\n\nimport \"os\"\n\nvar home, _ = os.UserHomeDir()\n"
	}, ""},
	{"no proof reads or names the owner's home", "a proof that reads the variable of the home", func(f map[string]string) {
		f["primitives/board/internal/domain/env_test.go"] = "package domain_test\n\nimport \"os\"\n\nvar home = os.Getenv(\"HOME\")\n"
	}, ""},
	{"no proof reads or names the owner's home", "a proof that names a folder of a person's machine", func(f map[string]string) {
		f["primitives/board/internal/domain/keys_test.go"] = "package domain_test\n\nvar keys = \"/Users/someone/.ssh\"\n"
	}, ""},
	{"no proof reads or names the owner's home", "a kit that names the home with a tilde", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/home.go"] = "package gatewaytest\n\nvar dir = \"~/work\"\n"
	}, ""},
}
