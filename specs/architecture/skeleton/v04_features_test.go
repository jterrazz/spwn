package skeleton_test

var fixturesV04 = []fixture{
	{features, "an extension named after a thing a machine can have", func(f map[string]string) {
		f["store/plugins/docker/entry.yaml"] = "kind: plugin\nname: docker\n"
		f["extensions/docker/README.md"] = bordered("docker", "It is docker.")
		f["extensions/docker/extension.yaml"] = manifest("docker")
		f["extensions/docker/extension.go"] = "package docker\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n"
	}, "An extension is named after a technology"},
	{features, "an extension named after a command a plugin provides", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "provides: [storage]\n"
	}, ""},
}
