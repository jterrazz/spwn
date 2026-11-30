package skeleton_test

var fixturesT02 = []fixture{
	{"no proof reads the real clock", "a proof that reads the clock", func(f map[string]string) {
		f["primitives/board/internal/domain/now_test.go"] = "package domain_test\n\nimport \"time\"\n\nvar started = time.Now()\n"
	}, ""},
	{"no proof reads the real clock", "a proof that sleeps", func(f map[string]string) {
		f["primitives/board/internal/domain/wait_test.go"] = "package domain_test\n\nimport \"time\"\n\nfunc wait() { time.Sleep(time.Second) }\n"
	}, ""},
	{"no proof reads the real clock", "a kit that starts a timer", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/timer.go"] = "package gatewaytest\n\nimport \"time\"\n\nvar timer = time.NewTimer(time.Second)\n"
	}, ""},
	{"no proof reads the real clock", "a proof that waits on a channel of time", func(f map[string]string) {
		f["primitives/board/internal/domain/after_test.go"] = "package domain_test\n\nimport \"time\"\n\nvar late = time.After(time.Minute)\n"
	}, ""},
}
