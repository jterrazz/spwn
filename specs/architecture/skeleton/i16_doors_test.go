package skeleton_test

var fixturesI16 = []fixture{
	{doors, "a brick of a space that runs a program itself", func(f map[string]string) {
		f["core/machine/machine/composition.go"] = "package machine\n\nimport _ \"os/exec\"\n"
	}, "A brick runs a program itself"},
	{doors, "an adapter of a primitive that opens the network", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"net\"\n"
	}, "An adapter opens the network"},
	{doors, "a part of the command line beside its connector that opens the network", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/data/data.go"] = "package data\n\nimport _ \"net\"\n"
	}, ""},
	{doors, "an adapter of an extension that writes a file", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/local/local.go"] = "package local\n\nimport \"os\"\n\nvar _ = os.WriteFile(\"kept\", nil, 0o600)\n"
	}, ""},
	{doors, "a file of the engine beside the one listed as still outside its door, that writes a file", func(f map[string]string) {
		f["app/engine/log.go"] = "package engine\n\nimport \"os\"\n\nvar _ = os.WriteFile(\"log\", nil, 0o600)\n"
	}, ""},
	{doors, "a brick that opens a database", func(f map[string]string) {
		f["core/machine/machine/composition.go"] = "package machine\n\nimport _ \"database/sql\"\n"
	}, ""},
	{doors, "an adapter that came behind its door and kept its line", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/tart/host.go"] = "package tart\n"
	}, ""},
	{doors, "an adapter of an extension that reads a file", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/local/local.go"] = "package local\n\nimport \"os\"\n\nvar _, _ = os.ReadFile(\"kept\")\n"
	}, "An adapter reads a file itself"},
	{doors, "an adapter of a primitive that opens a file", func(f map[string]string) {
		f["primitives/spec/internal/infrastructure/files/files.go"] = "package files\n\nimport \"os\"\n\nvar _, _ = os.Open(\"spec\")\n"
	}, ""},
	{doors, "an adapter that reads behind its door and kept its line of reads", func(f map[string]string) {
		f["app/engine/engine.go"] = "package engine\n"
	}, ""},
	{doors, "a brick that hands the folder of the project as a whole, around the door", func(f map[string]string) {
		f["core/engine/engine/project.go"] = "package engine\n\nimport \"os\"\n\nvar project = os.DirFS(\".\")\n"
	}, ""},
	{doors, "an adapter of a brick that lists the store of the project by a pattern", func(f map[string]string) {
		f["core/machine/setting/internal/infrastructure/files/plugins.go"] = "package files\n\nimport \"path/filepath\"\n\nvar plugins, _ = filepath.Glob(\"store/plugins/*/entry.yaml\")\n"
	}, ""},
	{doors, "an adapter of an extension that calls the system on a descriptor itself", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/local/local.go"] = "package local\n\nvar _ = unix.Openat\n"
	}, "An adapter calls the system itself"},
	{doors, "a brick that imports the calls of the system", func(f map[string]string) {
		f["core/machine/machine/composition.go"] = "package machine\n\nimport _ \"golang.org/x/sys/unix\"\n"
	}, ""},
	{doors, "an adapter of a primitive that imports syscall", func(f map[string]string) {
		f["primitives/spec/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"syscall\"\n"
	}, ""},
	{doors, "an adapter of a primitive that opens a file below a folder of its own", func(f map[string]string) {
		f["primitives/spec/internal/infrastructure/files/files.go"] = "package files\n\nimport \"os\"\n\nvar _, _ = os.OpenInRoot(\".\", \"spec\")\n"
	}, ""},
	{doors, "a file of the storage extension beside the one listed as still reading outside its door, that reads a file", func(f map[string]string) {
		f["extensions/storage/internal/infrastructure/local/size.go"] = "package local\n\nimport \"os\"\n\nvar _, _ = os.Stat(\".\")\n"
	}, ""},
	{doors, "an adapter of a brick that looks at a file by its path", func(f map[string]string) {
		f["core/engine/engine/internal/infrastructure/files/stat.go"] = "package files\n\nimport \"os\"\n\nvar _, _ = os.Lstat(\".spwn\")\n"
	}, ""},
}
