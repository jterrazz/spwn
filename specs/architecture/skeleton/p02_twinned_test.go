package skeleton_test

var fixturesP02 = []fixture{
	{twinned, "the package that says another number", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] = "export const api = 1;\n"
	}, "The API has two numbers"},
	{twinned, "the package that says no number", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] = "export const other = 0;\n"
	}, ""},
	{twinned, "the package that exports from another folder", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] += "export * from '../more';\n"
	}, ""},
}
