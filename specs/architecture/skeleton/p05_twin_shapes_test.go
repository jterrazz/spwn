package skeleton_test

import (
	"strings"
)

var fixturesP05 = []fixture{
	{twinShapes, "a key of a block the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/page.go"] = soundNotice
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly detail: string; readonly kind: 'notice' };\n\nexport type Other = 1;\n"
	}, "core/extension/package/src/index.ts: the block `notice` reads the keys [detail], and `Notice` of core/kernel/page writes [action detail]", "The desktop leaves out a key of a block"},
	{twinShapes, "a key of a block the kernel always writes and the package reads as optional", func(f map[string]string) {
		f["core/kernel/page/page.go"] = soundNotice
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | {\n          readonly action?: Action;\n          readonly detail?: string;\n          readonly kind: 'notice';\n      };\n\nexport type Other = 1;\n"
	}, "core/extension/package/src/index.ts: the block `notice` reads `detail` as optional, and `Notice` of core/kernel/page writes it as required", ""},
	{twinShapes, "a key of a page of a machine the contract writes and the package does not read", func(f map[string]string) {
		f["core/machine/machine/contract/list.go"] = "package contract\n\ntype Page struct {\n\tIcon string `json:\"icon\"`\n\tID   string `json:\"id\"`\n}\n"
	}, "core/extension/package/src/index.ts: `Page` reads the keys [id], and `Page` of core/machine/machine/contract writes [icon id]", "The desktop lists a page without its icon"},
	{twinShapes, "a key of a page of an extension the contract writes and the package does not read", func(f map[string]string) {
		f["core/engine/engine/contract/extensions.go"] = "package contract\n\ntype Page struct {\n\tID    string `json:\"id\"`\n\tOrder int    `json:\"order\"`\n}\n"
	}, "core/extension/package/src/index.ts: `Page` reads the keys [id], and `Page` of core/engine/engine/contract writes [id order]", "The desktop lists an outlined page without its place"},
	{twinShapes, "a block the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/page.go"] = soundNotice
	}, "core/extension/package/src/index.ts: reads no block `notice`, which core/kernel/page writes", ""},
	{twinShapes, "a block whose keys no struct of its own says", func(f map[string]string) {
		f["core/kernel/page/page.go"] = "package page\n\nfunc (Notice) block() string { return \"notice\" }\n\ntype Notice = struct{ Detail string }\n"
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly detail: string; readonly kind: 'notice' };\n\nexport type Other = 1;\n"
	}, "core/kernel/page: writes the block `notice` as `Notice`, whose keys no struct of its own says", ""},
	{twinShapes, "a page the package does not read", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] = strings.Replace(f["core/extension/package/src/index.ts"], "\nexport type Page = {\n    readonly id: string;\n};\n", "", 1)
	}, "core/extension/package/src/index.ts: reads no `Page`, which [core/machine/machine/contract core/engine/engine/contract] write", ""},
	{twinShapes, "a page the package reads and a contract does not write", func(f map[string]string) {
		delete(f, "core/engine/engine/contract/extensions.go")
	}, "core/engine/engine/contract: writes no `Page`, which core/extension/package/src/index.ts reads", ""},
}
