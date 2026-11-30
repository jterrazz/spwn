package skeleton_test

import (
	"strings"
)

var fixturesV03 = []fixture{
	{worded, "a document of the store that says the retired word", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = strings.Replace(f["store/plugins/timezone/entry.yaml"], "The clock.", "The package of the clock.", 1)
	}, "The store says the retired word"},
	{worded, "a page of the core that says the retired word", func(f map[string]string) {
		f["core/kernel/call/README.md"] += "\nThe package every contract imports.\n"
	}, ""},
	{worded, "a comment of an extension that says the retired word", func(f map[string]string) {
		f["extensions/storage/extension.go"] += "\n// value: the packages a machine keeps.\n"
	}, ""},
	{worded, "a page of the manual that says the retired word", func(f map[string]string) {
		f["docs/README.md"] += "\nEvery Package of the store.\n"
	}, ""},
	{worded, "a file of the root that says the retired word", func(f map[string]string) {
		f["README.md"] += "\nRead `package.json`, then install the package.\n"
	}, ""},
	{worded, "a comment of the manifest of Cargo that says the retired word", func(f map[string]string) {
		f["app/desktop/native/Cargo.toml"] = "[package]\n# the package of the desktop\nname = \"desktop\"\n"
	}, "The manifest of a tool says the retired word beyond its form"},
	{worded, "a name in the lock of Cargo that says the retired word", func(f map[string]string) {
		f["app/desktop/native/Cargo.lock"] = "[[package]]\nname = \"package\"\n"
	}, ""},
	{worded, "the table of Cargo in a file that is not Cargo's", func(f map[string]string) {
		f["app/desktop/native/tauri.toml"] = "[package]\nname = \"desktop\"\n"
	}, ""},
	{worded, "the manifest of Swift that says the retired word beyond its one line", func(f map[string]string) {
		f["app/desktop/native/macos/menubar/Package.swift"] = "import PackageDescription\n\nlet package = Package(\n    name: \"MenuBar\" // the package of the menu bar\n)\n"
	}, ""},
}
