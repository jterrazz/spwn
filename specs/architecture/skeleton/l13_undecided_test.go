package skeleton_test

var fixturesL13 = []fixture{
	{undecided, "a presenter that counts", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport \"strconv\"\n\nfunc count(d []int) string { return strconv.Itoa(len(d)) }\n"
	}, "app/cli/presentation/presenter/machines.go: says len(: a count is the engine to give", "A presenter counts"},
	{undecided, "a presenter that sizes a list", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nfunc rows(d []int) []string { return make([]string, 0, cap(d)) }\n"
	}, "app/cli/presentation/presenter/machines.go: says cap(: a count is the engine to give", ""},
	{undecided, "a presenter that tests a list for emptiness", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nfunc none(d []int) bool {\n\tfor range d {\n\t\treturn false\n\t}\n\treturn true\n}\n"
	}, "app/cli/presentation/presenter/machines.go: ranges over a list to hold nothing of it", "A presenter tests a list for emptiness"},
	{undecided, "a presenter that sorts", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"slices\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports slices: a presenter decides nothing", ""},
	{undecided, "a presenter that holds a threshold", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nfunc full(free int) bool { return free <= 8 }\n"
	}, "app/cli/presentation/presenter/machines.go: compares with <=: a presenter decides nothing", ""},
}
