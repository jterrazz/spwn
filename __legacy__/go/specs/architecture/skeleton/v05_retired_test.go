package skeleton_test

var fixturesV05 = []fixture{
	{"a retired word stays retired", "a file named with a retired word", func(f map[string]string) {
		f["primitives/board/internal/domain/daemon.go"] = "package domain\n"
	}, ""},
	{"a retired word stays retired", "a name that says a retired word in camel case", func(f map[string]string) {
		f["primitives/board/internal/domain/start.go"] = "package domain\n\nfunc startDaemon() {}\n"
	}, ""},
	{"a retired word stays retired", "a name that says a retired word in its plural", func(f map[string]string) {
		f["primitives/board/internal/domain/lists.go"] = "package domain\n\nvar catalogs = 1\n"
	}, ""},
	{"a retired word stays retired", "a name that says package", func(f map[string]string) {
		f["primitives/board/internal/domain/manager.go"] = "package domain\n\nvar packageManager = 1\n"
	}, ""},
}
