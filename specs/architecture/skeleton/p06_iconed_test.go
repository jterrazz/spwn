package skeleton_test

import (
	"strings"
)

var fixturesP06 = []fixture{
	{iconed, "an icon the kernel draws and the package does not read", func(f map[string]string) {
		f["core/kernel/page/icon.go"] = strings.Replace(soundIcons, "\tLayersIcon Icon = \"layers\"\n", "\tLayersIcon Icon = \"layers\"\n\tPlugIcon   Icon = \"plug\"\n", 1)
	}, "The desktop is offered an icon it cannot name"},
	{iconed, "an icon the package reads and the kernel does not draw", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] = strings.Replace(f["core/extension/package/src/index.ts"], "'layers';", "'layers' | 'sun';", 1)
	}, ""},
	{iconed, "a page that says an icon no face draws", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "icon: key", "icon: rocket", 1)
	}, "A page says an icon no face draws"},
	{iconed, "a page that says no icon", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], " icon: key,", "", 1)
	}, ""},
	{iconed, "an outline whose page says an icon no face draws", func(f map[string]string) {
		f["extensions/awake/extension.yaml"] = strings.Replace(f["extensions/awake/extension.yaml"], "icon: layers", "icon: moon", 1)
	}, ""},
	{iconed, "an outline whose page says no title", func(f map[string]string) {
		f["extensions/awake/extension.yaml"] = strings.Replace(f["extensions/awake/extension.yaml"], "title: Awake, ", "", 1)
	}, ""},
	{iconed, "a page that says no place in the tree", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], " order: 1,", "", 1)
	}, ""},
	{iconed, "two pages of one space at one place", func(f map[string]string) {
		f["extensions/awake/extension.yaml"] = strings.Replace(f["extensions/awake/extension.yaml"], "order: 2", "order: 1", 1)
	}, "Two extensions tie in the tree"},
}
