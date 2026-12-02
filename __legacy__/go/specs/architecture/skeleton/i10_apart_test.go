package skeleton_test

var fixturesI10 = []fixture{
	{apart, "an import of what is replaced", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"spwn.sh/__legacy__/machines\"\n"
	}, ""},
	{apart, "an import of a package outside every zone", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"spwn.sh/packages/world\"\n"
	}, ""},
	{apart, "a library the skeleton does not list", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"github.com/spf13/cobra\"\n"
	}, ""},
	{apart, "a listed library in a place that may not import it", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, ""},
	{apart, "a brick that opens the database through the driver itself", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"modernc.org/sqlite\"\n"
	}, ""},
	{apart, "a brick that imports what the driver of the database is built on", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"modernc.org/libc\"\n"
	}, ""},
	{apart, "a part of the command line beside the adapter that reads its messages, that imports the reader", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, ""},
	{apart, "a module that replaces a path", func(f map[string]string) {
		f["go.mod"] += "\nreplace spwn.sh/x => ./x\n"
	}, ""},
	{apart, "a module that requires another library", func(f map[string]string) {
		f["go.mod"] += "\nrequire github.com/spf13/cobra v1.0.0\n"
	}, ""},
}
