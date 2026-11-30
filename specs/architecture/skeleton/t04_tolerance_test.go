package skeleton_test

var fixturesT04 = []fixture{
	{"no proof retries and none tolerates", "a proof that waits for a state to come", func(f map[string]string) {
		f["primitives/board/internal/domain/eventually_test.go"] = "package domain_test\n\nfunc TestLater(t *testing.T) {\n\tassert.Eventually(t, ready, 1, 1)\n}\n"
	}, ""},
	{"no proof retries and none tolerates", "a proof that loops around an assertion", func(f map[string]string) {
		f["primitives/board/internal/domain/retry_test.go"] = "package domain_test\n\nfunc TestAgain(t *testing.T) {\n\tfor i := 0; i < 3; i++ {\n\t\tif ready() {\n\t\t\tt.Errorf(\"not yet\")\n\t\t}\n\t}\n}\n"
	}, ""},
	{"no proof retries and none tolerates", "a proof that reads a stream for a word", func(f map[string]string) {
		f["primitives/board/internal/domain/said_test.go"] = "package domain_test\n\nimport \"strings\"\n\nfunc TestSays(t *testing.T) {\n\tif !strings.Contains(stdout, \"hello\") {\n\t\tt.Fatal(stdout)\n\t}\n}\n"
	}, ""},
	{"no proof retries and none tolerates", "a proof that tolerates a difference", func(f map[string]string) {
		f["primitives/board/internal/domain/delta_test.go"] = "package domain_test\n\nfunc TestNear(t *testing.T) {\n\tassert.InDelta(t, 1.0, got, 0.1)\n}\n"
	}, ""},
	{"no proof retries and none tolerates", "a proof that retries a count of times", func(f map[string]string) {
		f["primitives/board/internal/domain/count_test.go"] = "package domain_test\n\nfunc TestCount(t *testing.T) {\n\tfor range 3 {\n\t\tt.Fatalf(\"not yet\")\n\t}\n}\n"
	}, ""},
}
