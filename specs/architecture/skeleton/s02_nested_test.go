package skeleton_test

var fixturesS02 = []fixture{
	{nested, "a plugin that names a kit", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "kits: [tools]\n"
	}, "A plugin names what is above it"},
	{nested, "a plugin that requires a plugin the store does not hold", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "requires: [ghost]\n"
	}, ""},
}
