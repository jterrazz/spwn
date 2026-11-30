package skeleton_test

var fixturesI10 = []fixture{
	{apart, "an import of what is replaced", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"spwn.sh/__legacy__/machines\"\n"
	}, "core/kernel/call/call.go: imports spwn.sh/__legacy__/machines, which is not the skeleton", ""},
	{apart, "an import of a package outside every zone", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"spwn.sh/packages/world\"\n"
	}, "core/kernel/call/call.go: imports spwn.sh/packages/world, which is not the skeleton", ""},
	{apart, "a library the skeleton does not list", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"github.com/spf13/cobra\"\n"
	}, "core/kernel/call/call.go: imports github.com/spf13/cobra, a library the skeleton does not list for it", ""},
	{apart, "a listed library in a place that may not import it", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, "core/kernel/call/call.go: imports go.yaml.in/yaml/v3, a library the skeleton does not list for it", ""},
	{apart, "a module that replaces a path", func(f map[string]string) {
		f["go.mod"] += "\nreplace spwn.sh/x => ./x\n"
	}, "go.mod: replace spwn.sh/x => ./x", ""},
	{apart, "a module that requires another library", func(f map[string]string) {
		f["go.mod"] += "\nrequire github.com/spf13/cobra v1.0.0\n"
	}, "go.mod: require github.com/spf13/cobra v1.0.0", ""},
}
