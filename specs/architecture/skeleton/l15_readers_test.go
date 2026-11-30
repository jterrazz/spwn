package skeleton_test

var fixturesL15 = []fixture{
	{readers, "the terminal adapter that reads a variable of its own", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/reader.go"] = "package terminal\n\nimport \"os\"\n\nvar wide = os.Getenv(\"COLUMNS\")\n"
	}, "app/cli/infrastructure/outbound/terminal/reader.go: reads \"COLUMNS\": the terminal adapter reads", "The terminal adapter reads the environment at large"},
	{readers, "the terminal adapter that reads the whole environment", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/reader.go"] = "package terminal\n\nimport \"os\"\n\nvar all = os.Environ()\n"
	}, "app/cli/infrastructure/outbound/terminal/reader.go: says os.Environ: the terminal adapter reads each variable it needs by name", ""},
}
