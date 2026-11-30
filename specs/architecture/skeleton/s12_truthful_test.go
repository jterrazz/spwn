package skeleton_test

import (
	"strings"
)

var fixturesS12 = []fixture{
	{truthful, "a case that claims a proof its document does not exercise", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = strings.Replace(noKind, ". no-kind", ". other-kind", 1)
	}, "A case claims what it does not exercise"},
	{truthful, "a case whose sentence is no longer the one read", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = strings.Replace(noKind, "opens with", "starts with", 1)
	}, ""},
	{truthful, "a proof on a system claimed with no run on one", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "A case claims a proof on a system no run makes"},
	{truthful, "a run on a system that stays green without the property", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "A run on a system stays green without its property"},
	{truthful, "a run on a system that sees a word written, never which", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "A run on a system stays green with another word"},
}
