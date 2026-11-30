package skeleton_test

import (
	"strings"
)

var fixturesP01 = []fixture{
	{paged, "a manifest that still says a tab", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "tabs:\n    - {id: old, title: Old, display: old, call: accounts.list}\n"
	}, "extensions/accounts/extension.yaml: says `tabs` or `glances`", "A unit still says a tab"},
	{paged, "a brick that still says a glance", func(f map[string]string) {
		f[machineBrick] += "    glances: [busy]\n"
	}, "core/machine/machine/brick.yaml: says `tabs` or `glances`", ""},
	{paged, "a page that is blocks and code together", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "code: signins}", "code: signins, blocks: true}", 1)
	}, "the page sign-ins is blocks and code together", "A page has two authors"},
	{paged, "a page that is neither blocks nor code", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", code: signins}", "}", 1)
	}, "the page sign-ins is neither blocks nor code", ""},
	{paged, "a coded page with no file", func(f map[string]string) {
		delete(f, "extensions/accounts/display/signins.ts")
	}, "the page sign-ins is drawn by the code signins, and display/signins.ts is not there", "A coded page has no code"},
	{paged, "a page laid out in a pattern nothing knows", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "pattern: table", "pattern: wall", 1)
	}, `the page sign-ins is laid out in "wall"`, ""},
	{paged, "a page answered by a call the extension does not give", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "call: accounts.list, code", "call: accounts.free, code", 1)
	}, `the page sign-ins is answered by "accounts.free"`, ""},
	{paged, "a body no page names", func(f map[string]string) {
		f["extensions/accounts/display/other.ts"] = "export const other = 1;\n"
	}, "extensions/accounts/display/other.ts: a body no page of its unit names", ""},
	{paged, "TypeScript of an extension outside its coded pages", func(f map[string]string) {
		f["extensions/accounts/internal/draw.ts"] = "export const drawn = 1;\n"
	}, "extensions/accounts/internal/draw.ts: the TypeScript of an extension lives in `display/` alone", "An extension holds TypeScript beside its pages"},
	{paged, "a presenter beside no page of blocks", func(f map[string]string) {
		f["extensions/accounts/page/signins.go"] = "package page\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, "extensions/accounts/page/signins.go: a presenter, and no page of its extension is blocks", ""},
	{paged, "a presenter that imports what asks", func(f map[string]string) {
		blocks(f)
		f["extensions/accounts/page/signins.go"] = "package page\n\nimport _ \"spwn.sh/extensions/accounts/internal/application\"\n"
	}, "extensions/accounts/page/signins.go: imports extensions/accounts/internal/application: a presenter is handed an answer", "A presenter asks"},
}
