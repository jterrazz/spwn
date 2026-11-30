package skeleton_test

var fixturesT05 = []fixture{
	{"no test is skipped", "a test that skips itself", func(f map[string]string) {
		f["primitives/board/internal/domain/skip_test.go"] = "package domain_test\n\nfunc TestLater(t *testing.T) {\n\tt.Skip(\"not now\")\n}\n"
	}, ""},
	{"no test is skipped", "a test a build constraint hides", func(f map[string]string) {
		f["primitives/board/internal/domain/tagged_test.go"] = "//go:build never\n\npackage domain_test\n"
	}, ""},
}
