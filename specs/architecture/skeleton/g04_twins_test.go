package skeleton_test

var fixturesG04 = []fixture{
	{twins, "a display that declares by hand the type it is handed generated", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "interface SignIns { rows: string[] }\n"
	}, "extensions/accounts/display/signins.ts: declares SignIns, which extensions/accounts/display/contract.ts is handed generated from Go", "TypeScript copies a shape Go owns"},
	{twins, "the window that declares by hand a type of a display of another unit", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "export type Thread = { messages: string[] };\n"
	}, "app/desktop/src/window.ts: declares Thread, which primitives/board/display/contract.ts is handed generated from Go", ""},
}
