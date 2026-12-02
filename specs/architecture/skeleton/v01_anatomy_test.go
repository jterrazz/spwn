package skeleton_test

var fixturesV01 = []fixture{
	{anatomy, "a name the anatomy does not know", func(f map[string]string) {
		f["primitives/board/helpers/x.go"] = "package helpers\n"
	}, ""},
	{anatomy, "a folder of internal that is no layer", func(f map[string]string) {
		f["primitives/board/internal/utils/x.go"] = "package utils\n"
	}, ""},
	{anatomy, "a folder of a zone that is no brick", func(f map[string]string) {
		f["primitives/notes/x.md"] = "soon\n"
	}, ""},
	{anatomy, "a folder of core that is no zone", func(f map[string]string) {
		f["core/shared/x.go"] = "package shared\n"
	}, ""},
	{anatomy, "a folder of the API it does not declare", func(f map[string]string) {
		f["core/extension/plugins/x.go"] = "package plugins\n"
	}, ""},
	{anatomy, "a folder an extension may not hold", func(f map[string]string) {
		f["extensions/storage/composition/x.go"] = "package composition\n"
	}, ""},
	{anatomy, "a second list in a program", func(f map[string]string) {
		f["app/composition/more.go"] = "package composition\n"
	}, ""},
	{anatomy, "a second file beside the one that composes the core", func(f map[string]string) {
		f["core/spaces.go"] = "package core\n"
	}, ""},
	{anatomy, "a fourth file of a workspace at the root of a member", func(f map[string]string) {
		f["extensions/bunfig.toml"] = "\n"
	}, ""},
	{anatomy, "a file of a workspace at the root of a zone of core", func(f map[string]string) {
		f["core/kernel/package.json"] = "{}\n"
	}, ""},
	{anatomy, "a file of a workspace in a brick", func(f map[string]string) {
		f["primitives/board/tsconfig.json"] = "{}\n"
	}, ""},
	{anatomy, "a Go file in a folder of TypeScript", func(f map[string]string) {
		f["core/kernel/call/specs/call.test.ts"] = "export {};\n"
		f["core/kernel/call/specs/deep/x.go"] = "package deep\n"
	}, ""},
	{anatomy, "a file of a brick of the kernel that is neither Go nor TypeScript", func(f map[string]string) {
		f["core/kernel/call/call.ts"] = "export {};\n"
		f["core/kernel/call/notes.txt"] = "soon\n"
	}, ""},
	{anatomy, "a folder of a brick that holds no TypeScript", func(f map[string]string) {
		f["core/kernel/call/notes/soon.md"] = "soon\n"
	}, ""},
	{anatomy, "a folder of TypeScript in the kernel that is no brick", func(f map[string]string) {
		f["core/kernel/helpers/x.ts"] = "export {};\n"
	}, ""},
	{anatomy, "a file of TypeScript at the root of a zone", func(f map[string]string) {
		f["core/kernel/x.ts"] = "export {};\n"
	}, ""},
	{anatomy, "a file of TypeScript among the zones of core", func(f map[string]string) {
		f["core/x.ts"] = "export {};\n"
	}, ""},
}
