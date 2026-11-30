package skeleton_test

var fixturesV04 = []fixture{
	{features, "an extension named after a thing a machine can have", func(f map[string]string) {
		f["store/plugins/docker/entry.yaml"] = "kind: plugin\nname: docker\n"
		f["extensions/docker/README.md"] = bordered("docker", "It is docker.")
		f["extensions/docker/extension.yaml"] = manifest("docker")
		f["extensions/docker/extension.go"] = "package docker\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n"
	}, "extensions/docker: has the name of what the plugin store/plugins/docker gives a machine: an extension adds a capability to the program, and a thing a machine can have is a plugin of the store", "An extension is named after a technology"},
	{features, "an extension named after a command a plugin provides", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "provides: [storage]\n"
	}, "extensions/storage: has the name of what the plugin store/plugins/timezone gives a machine", ""},
}
