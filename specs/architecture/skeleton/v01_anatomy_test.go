package skeleton_test

var fixturesV01 = []fixture{
	{anatomy, "a name the anatomy does not know", func(f map[string]string) {
		f["primitives/board/helpers/x.go"] = "package helpers\n"
	}, "primitives/board/helpers: not a name of the anatomy", ""},
	{anatomy, "a folder of internal that is no layer", func(f map[string]string) {
		f["primitives/board/internal/utils/x.go"] = "package utils\n"
	}, "primitives/board/internal/utils: not a layer", ""},
	{anatomy, "a folder of a zone that is no brick", func(f map[string]string) {
		f["primitives/notes/x.md"] = "soon\n"
	}, "primitives/notes: neither a brick nor a name its zone declares", ""},
	{anatomy, "a folder of core that is no zone", func(f map[string]string) {
		f["core/shared/x.go"] = "package shared\n"
	}, "core/shared: sits among zones and is not one", ""},
	{anatomy, "a folder of the API it does not declare", func(f map[string]string) {
		f["core/extension/plugins/x.go"] = "package plugins\n"
	}, "core/extension/plugins: neither a brick nor a name its zone declares", ""},
	{anatomy, "a folder an extension may not hold", func(f map[string]string) {
		f["extensions/storage/composition/x.go"] = "package composition\n"
	}, "extensions/storage/composition: not a name of the anatomy", ""},
	{anatomy, "a second list in a program", func(f map[string]string) {
		f["app/composition/more.go"] = "package composition\n"
	}, "app/composition: not a name of the anatomy", ""},
	{anatomy, "a second file beside the one that composes the core", func(f map[string]string) {
		f["core/spaces.go"] = "package core\n"
	}, "core/spaces.go: sits among zones and is not one", ""},
}
