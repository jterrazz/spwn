package skeleton_test

var fixturesS10 = []fixture{
	{owedAlone, "a pending line for a key the manifest does not have", func(f map[string]string) {
		f["core/plugin/specs/schema/pending.txt"] += "plugin colour accepted\n"
	}, "core/plugin/specs/schema/pending.txt: `plugin colour accepted` is owed by no property of a document", "A pending line outlives its key"},
	{owedAlone, "a case that proves a key the manifest does not have", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = "- does: 'a colour'\n  proves: ['colour accepted']\n  given: \"kind: plugin\\n\"\n  says: ['1:1: it has no `name`', '1:1: it has no `summary`']\n"
	}, "core/plugin/specs/schema/manifest.cases.yaml: the case \"a colour\" proves `colour accepted`, which the document does not owe", ""},
}
