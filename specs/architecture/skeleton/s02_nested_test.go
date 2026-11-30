package skeleton_test

var fixturesS02 = []fixture{
	{nested, "a plugin that names a kit", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "kits: [tools]\n"
	}, "store/plugins/timezone: names tools under `kits`, which an entry of plugins never does", "A plugin names what is above it"},
	{nested, "a plugin that requires a plugin the store does not hold", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "requires: [ghost]\n"
	}, "store/plugins/timezone: names ghost under `requires`, which is no entry of store/plugins", ""},
}
