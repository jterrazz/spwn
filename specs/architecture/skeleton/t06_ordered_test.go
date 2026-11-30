package skeleton_test

var fixturesT06 = []fixture{
	{"no test depends on another", "a test that writes a variable of its package", func(f map[string]string) {
		f["primitives/board/internal/domain/shared_test.go"] = "package domain_test\n\nvar count int\n\nfunc TestFirst(t *testing.T) {\n\tcount++\n}\n"
	}, ""},
	{"no test depends on another", "a TestMain that prepares a state", func(f map[string]string) {
		f["primitives/board/internal/domain/main_test.go"] = "package domain_test\n\nfunc TestMain(m *testing.M) {\n\tprepare()\n\tos.Exit(m.Run())\n}\n"
	}, ""},
}
