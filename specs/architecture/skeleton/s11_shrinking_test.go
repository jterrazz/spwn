package skeleton_test

var fixturesS11 = []fixture{
	{shrinking, "a pending line a case already proves", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = noKind
	}, "A proof is given and its pending line stays"},
	{shrinking, "a pending line written twice", func(f map[string]string) {
		f["core/plugin/specs/schema/pending.txt"] += "plugin permissions effect\n"
	}, ""},
	{shrinking, "a pending line a run on a system already proves", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, ""},
}
