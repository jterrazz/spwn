package skeleton_test

var fixturesS11 = []fixture{
	{shrinking, "a pending line a case already proves", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = noKind
	}, "core/plugin/specs/schema/pending.txt: `plugin . no-kind` is pending, and the case \"no kind\" proves it: remove the line", "A proof is given and its pending line stays"},
	{shrinking, "a pending line written twice", func(f map[string]string) {
		f["core/plugin/specs/schema/pending.txt"] += "plugin permissions effect\n"
	}, "core/plugin/specs/schema/pending.txt: `plugin permissions effect` is written twice", ""},
	{shrinking, "a pending line a run on a system already proves", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "core/plugin/specs/schema/pending.txt: `plugin app.installs effect` is pending, and the case \"a tool that gives casks\" proves it: remove the line", ""},
}
