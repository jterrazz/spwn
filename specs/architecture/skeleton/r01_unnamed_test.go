package skeleton_test

var fixturesR01 = []fixture{
	{unnamed, "a brick of the core that names an extension", func(f map[string]string) {
		f["core/machine/setting/internal/application/set.go"] += "\nconst special = \"accounts\"\n"
	}, `core/machine/setting/internal/application/set.go: says "accounts", a name extensions/accounts gives: only the list of a program, ` + "`extensions.go`" + `, names an extension`, "The core names an extension"},
	{unnamed, "the window that names a display", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "if (tab.display === 'signins') {}\n"
	}, `app/desktop/src/window.ts: says "signins", a name extensions/accounts gives`, "The window names a display"},
	{unnamed, "a README of the core that names a tab", func(f map[string]string) {
		f["core/machine/machine/README.md"] += "\nIt shows sign-ins first.\n"
	}, `core/machine/machine/README.md: says "sign-ins", a name extensions/accounts gives`, ""},
	{unnamed, "a second file of a program that names an extension", func(f map[string]string) {
		f["app/program.go"] += "\nconst first = \"storage\"\n"
	}, `app/program.go: says "storage", a name extensions/storage gives`, ""},
	{unnamed, "a primitive that names an extension", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "// storage\n"
	}, `primitives/board/display/thread.ts: says "storage", a name extensions/storage gives`, ""},
}
