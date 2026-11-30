package skeleton_test

import (
	"strings"
)

var fixturesS12 = []fixture{
	{truthful, "a case that claims a proof its document does not exercise", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = strings.Replace(noKind, ". no-kind", ". other-kind", 1)
	}, "core/plugin/specs/schema/manifest.cases.yaml: the case \"no kind\" does not prove `. other-kind`: `other-kind` is proved by a document refused under that rule at ``, and this one is not", "A case claims what it does not exercise"},
	{truthful, "a case whose sentence is no longer the one read", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = strings.Replace(noKind, "opens with", "starts with", 1)
	}, "core/plugin/specs/schema/manifest.cases.yaml: the case \"no kind\" says [\"1:1: it has no `kind`: a plugin starts with `kind: plugin`\"], and its document is read with [\"1:1: it has no `kind`: a plugin opens with `kind: plugin`\"]", ""},
	{truthful, "a proof on a system claimed with no run on one", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "the case \"a tool that gives casks\" does not prove `app.installs effect`: `effect` is proved by a run on the fake systems, and no run is handed the documents of `plugin` yet", "A case claims a proof on a system no run makes"},
	{truthful, "a run on a system that stays green without the property", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "the case \"a tool that gives casks\" does not prove `app.installs effect`: its run stays green without `app.installs`: claimed, not exercised", "A run on a system stays green without its property"},
	{truthful, "a run on a system that sees a word written, never which", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "the case \"a tool that gives casks\" does not prove `app.installs effect`: its run stays green with each value at `app.installs` swapped for the next word of `apt`, `cask`, `bun`, `script`, `path`: claimed, not exercised", "A run on a system stays green with another word"},
}
