package skeleton_test

var fixturesS02 = []fixture{
	{nested, "a plugin that names a plugin pack", func(f map[string]string) {
		f["store/plugins/timezone.yaml"] += "packs: ['@spwn/tools']\n"
	}, "A plugin names what is above it"},
	{nested, "a plugin that requires a plugin the store does not hold", func(f map[string]string) {
		f["store/plugins/timezone.yaml"] += "requires: ['@spwn/ghost']\n"
	}, ""},
	{nested, "a shipped plugin that names a file of the owner", func(f map[string]string) {
		f["store/plugins/timezone.yaml"] += "requires: [clock]\n"
	}, ""},
}
