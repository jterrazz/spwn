package skeleton_test

var fixturesR01 = []fixture{
	{unnamed, "a brick of the core that names an extension", func(f map[string]string) {
		f["core/machine/setting/internal/application/set.go"] += "\nconst special = \"accounts\"\n"
	}, "The core names an extension"},
	{unnamed, "the window that names a display", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "if (tab.display === 'signins') {}\n"
	}, "The window names a display"},
	{unnamed, "a README of the core that names a tab", func(f map[string]string) {
		f["core/machine/machine/README.md"] += "\nIt shows sign-ins first.\n"
	}, ""},
	{unnamed, "a second file of a program that names an extension", func(f map[string]string) {
		f["app/program.go"] += "\nconst first = \"storage\"\n"
	}, ""},
	{unnamed, "a primitive that names an extension", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "// storage\n"
	}, ""},
}
