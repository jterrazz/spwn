package skeleton_test

import (
	"strings"
)

var fixturesP05 = []fixture{
	{twinShapes, "a key of a block the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/page.go"] = soundNotice
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly detail: string; readonly kind: 'notice' };\n\nexport type Other = 1;\n"
	}, "The desktop leaves out a key of a block"},
	{twinShapes, "a key of a block the kernel always writes and the package reads as optional", func(f map[string]string) {
		f["core/kernel/page/page.go"] = soundNotice
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | {\n          readonly action?: Action;\n          readonly detail?: string;\n          readonly kind: 'notice';\n      };\n\nexport type Other = 1;\n"
	}, ""},
	{twinShapes, "a key of a page of a machine the contract writes and the package does not read", func(f map[string]string) {
		f["core/machine/machine/contract/list.go"] = "package contract\n\ntype Page struct {\n\tIcon string `json:\"icon\"`\n\tID   string `json:\"id\"`\n}\n"
	}, "The desktop lists a page without its icon"},
	{twinShapes, "a key of a page of an extension the contract writes and the package does not read", func(f map[string]string) {
		f["core/engine/engine/contract/extensions.go"] = "package contract\n\ntype Page struct {\n\tID    string `json:\"id\"`\n\tOrder int    `json:\"order\"`\n}\n"
	}, "The desktop lists an outlined page without its place"},
	{twinShapes, "a block the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/page.go"] = soundNotice
	}, ""},
	{twinShapes, "a block whose keys no struct of its own says", func(f map[string]string) {
		f["core/kernel/page/page.go"] = "package page\n\nfunc (Notice) block() string { return \"notice\" }\n\ntype Notice = struct{ Detail string }\n"
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly detail: string; readonly kind: 'notice' };\n\nexport type Other = 1;\n"
	}, ""},
	{twinShapes, "a page the package does not read", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] = strings.Replace(f["core/extension/package/src/index.ts"], "\nexport type Page = {\n    readonly id: string;\n};\n", "", 1)
	}, ""},
	{twinShapes, "a page the package reads and a contract does not write", func(f map[string]string) {
		delete(f, "core/engine/engine/contract/extensions.go")
	}, ""},
}
