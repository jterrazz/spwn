package skeleton_test

var fixturesM03 = []fixture{
	{owners, "a path that does not exist", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/tunnels` | `deleted` | gone |\n"
	}, ""},
	{owners, "a path with two owners", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports` | `deleted` | gone |\n"
	}, ""},
	{owners, "a path that is the skeleton", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `primitives/board/contract` | `deleted` | gone |\n"
	}, ""},
	{owners, "a path that leaves the repository", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `../elsewhere` | `deleted` | gone |\n"
	}, ""},
	{owners, "a destination that is no brick", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports/x.go` | `core/machine/tunnels` | |\n"
	}, ""},
	{owners, "a path deleted with no reason", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports/x.go` | `deleted` | |\n"
	}, ""},
	{owners, "a path that goes to a face of the program", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports/x.go` | `app/menubar` | |\n"
	}, ""},
}
