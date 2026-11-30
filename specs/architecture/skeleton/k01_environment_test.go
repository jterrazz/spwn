package skeleton_test

var fixturesK01 = []fixture{
	{environment, "the application of an extension that reads a variable", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] += "\nvar endpoint = os.Getenv(\"ACCOUNTS_ENDPOINT\")\n"
	}, "extensions/accounts/internal/application/signins.go: says os.Getenv: only core/engine/engine/internal/infrastructure/process reads the environment", "A unit reads a variable of the environment"},
	{environment, "a brick of the core that reads a variable", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nvar binary, _ = os.LookupEnv(\"TART\")\n"
	}, "core/machine/machine/composition.go: says os.LookupEnv", ""},
	{environment, "a face that reads its own environment", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "const address = process.env.SPWN_ADDRESS;\n"
	}, "app/desktop/src/window.ts: says process.env", ""},
	{environment, "a display that reads the environment of its bundle", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "const mode = import.meta.env.MODE;\n"
	}, "primitives/board/display/thread.ts: says import.meta.env", ""},
	{environment, "the generic UI of the command line that reads who it prints for", func(f map[string]string) {
		f["app/cli/presentation/ui/colour.go"] = "package ui\n\nimport \"os\"\n\nvar plain = os.Getenv(\"NO_COLOR\")\n"
	}, "app/cli/presentation/ui/colour.go: says os.Getenv", "The command line detects its reader in a second place"},
}
