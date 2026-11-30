package skeleton_test

var fixturesP03 = []fixture{
	{blocked, "a block the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/page.go"] = "package page\n\nfunc (Notice) block() string { return \"notice\" }\nfunc (Wall) block() string   { return \"wall\" }\n"
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly kind: 'notice' };\n\nexport type Other = 1;\n"
	}, "core/extension/package/src/index.ts: reads no block `wall`, which core/kernel/page writes", "The desktop draws a block the kernel does not know"},
	{blocked, "a block the package reads and the kernel does not write", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly kind: 'wall' };\n\nexport type Other = 1;\n"
	}, "core/extension/package/src/index.ts: reads the block `wall`, which core/kernel/page does not write", ""},
	{blocked, "a face that declares a block of its own", func(f map[string]string) {
		f["app/desktop/src/application/page/block.ts"] = "export type Block =\n    | { readonly kind: 'cards' };\n"
	}, "app/desktop/src/application/page/block.ts: declares a `Block` of its own", ""},
	{blocked, "a face that declares a tree of its own", func(f map[string]string) {
		f["app/desktop/src/application/gateway/engine.ts"] = "export type Navigation = {\n    readonly machine: readonly string[];\n};\n"
	}, "app/desktop/src/application/gateway/engine.ts: declares a `Navigation` of its own", "The desktop declares a tree of its own"},
	{blocked, "a face that declares a read of a page of its own", func(f map[string]string) {
		f["app/desktop/src/application/gateway/engine.ts"] = "export type PageRead =\n    | { readonly state: 'absent' };\n"
	}, "app/desktop/src/application/gateway/engine.ts: declares a `PageRead` of its own", ""},
}
