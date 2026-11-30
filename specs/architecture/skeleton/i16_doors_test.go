package skeleton_test

var fixturesI16 = []fixture{
	{doors, "a brick of a space that runs a program itself", func(f map[string]string) {
		f["core/machine/machine/composition.go"] = "package machine\n\nimport _ \"os/exec\"\n"
	}, "core/machine/machine/composition.go: imports os/exec: a program is run behind core/engine/system alone", "A brick runs a program itself"},
	{doors, "an adapter of a primitive that opens the network", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"net\"\n"
	}, "primitives/board/internal/infrastructure/files/files.go: imports net: the network is opened under core/engine/link and by the face that listens alone", "An adapter opens the network"},
	{doors, "an adapter of an extension that writes a file", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/local/local.go"] = "package local\n\nimport \"os\"\n\nvar _ = os.WriteFile(\"kept\", nil, 0o600)\n"
	}, "extensions/accounts/internal/infrastructure/local/local.go: says os.WriteFile: a file is written behind core/engine/system alone", ""},
	{doors, "a brick that opens a database", func(f map[string]string) {
		f["core/machine/machine/composition.go"] = "package machine\n\nimport _ \"database/sql\"\n"
	}, "core/machine/machine/composition.go: imports database/sql: the database is opened under core/engine/memory alone", ""},
	{doors, "an adapter that came behind its door and kept its line", func(f map[string]string) {
		f["core/machine/setting/internal/infrastructure/files/store.go"] = "package files\n"
	}, "core/machine/setting/internal/infrastructure/files: listed as still outside its door, and reaches no real system: its line leaves the list", ""},
}
