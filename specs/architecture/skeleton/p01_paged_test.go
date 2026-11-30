package skeleton_test

import (
	"strings"
)

var fixturesP01 = []fixture{
	{paged, "a manifest that still says a tab", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "tabs:\n    - {id: old, title: Old, display: old, call: accounts.list}\n"
	}, "A unit still says a tab"},
	{paged, "a brick that still says a glance", func(f map[string]string) {
		f[machineBrick] += "    glances: [busy]\n"
	}, ""},
	{paged, "a page that is blocks and code together", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "code: signins}", "code: signins, blocks: true}", 1)
	}, "A page has two authors"},
	{paged, "a page that is neither blocks nor code", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", code: signins}", "}", 1)
	}, ""},
	{paged, "a coded page with no file", func(f map[string]string) {
		delete(f, "extensions/accounts/display/signins.ts")
	}, "A coded page has no code"},
	{paged, "a page laid out in a pattern nothing knows", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "pattern: table", "pattern: wall", 1)
	}, ""},
	{paged, "a page answered by a call the extension does not give", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "call: accounts.list, code", "call: accounts.free, code", 1)
	}, ""},
	{paged, "a body no page names", func(f map[string]string) {
		f["extensions/accounts/display/other.ts"] = "export const other = 1;\n"
	}, ""},
	{paged, "TypeScript of an extension outside its coded pages", func(f map[string]string) {
		f["extensions/accounts/internal/draw.ts"] = "export const drawn = 1;\n"
	}, "An extension holds TypeScript beside its pages"},
	{paged, "a presenter beside no page of blocks", func(f map[string]string) {
		f["extensions/accounts/page/signins.go"] = "package page\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, ""},
	{paged, "a presenter that imports what asks", func(f map[string]string) {
		blocks(f)
		f["extensions/accounts/page/signins.go"] = "package page\n\nimport _ \"spwn.sh/extensions/accounts/internal/application\"\n"
	}, "A presenter asks"},
}
