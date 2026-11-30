package skeleton_test

import "testing"

// value: what the code rules leave alone: each is the sound tree with one more file that only looks like a crossing.
var leftAlone = []struct {
	rule  string
	keeps string
	files map[string]string
}{
	{"the program never runs sudo", "a repair that tells the owner the line to type", map[string]string{
		"primitives/board/internal/infrastructure/files/told.go": "package files\n\nvar told = failure.Mode{Repair: \"run `sudo reboot` yourself\"}\n",
	}},
	{"a lock is released by defer", "a lock whose release is deferred on the next line", map[string]string{
		"primitives/board/internal/infrastructure/files/held.go": "package files\n\nfunc read() {\n\tmu.Lock()\n\tdefer mu.Unlock()\n}\n",
	}},
	{"no proof retries and none tolerates", "a table, which is a range over its cases", map[string]string{
		"primitives/board/internal/domain/table_test.go": "package domain_test\n\nfunc TestTable(t *testing.T) {\n\tfor _, c := range cases {\n\t\tt.Errorf(\"%s\", c)\n\t}\n}\n",
	}},
	{"no test depends on another", "a TestMain that only runs the tests", map[string]string{
		"primitives/board/internal/domain/main_test.go": "package domain_test\n\nfunc TestMain(m *testing.M) {\n\tos.Exit(m.Run())\n}\n",
	}},
	{"a failure is its unit's own and says its repair", "a failure whose code opens with its unit", map[string]string{
		"core/machine/machine/contract/own.go": "package contract\n\nimport \"spwn.sh/core/kernel/failure\"\n\nvar Own = failure.Mode{Code: \"machine.own\", When: \"a\", Repair: \"b\"}\n",
	}},
	{"every declared outcome has a spec", "a failure a spec ends in", map[string]string{
		"core/machine/machine/contract/own.go":   "package contract\n\nimport (\n\t\"spwn.sh/core/kernel/call\"\n\t\"spwn.sh/core/kernel/failure\"\n)\n\nvar Own = failure.Mode{Code: \"machine.own\", When: \"a\", Repair: \"b\"}\n\nvar Show = call.Declaration[In, Out]{Name: \"machines.show\", Errors: []failure.Mode{Own}}\n",
		"core/machine/machine/specs/own_test.go": "package specs_test\n\nconst raised = \"machine.own: dev\"\n",
	}},
	{"a destructive call declares its confirmation", "a deletion that states what is lost", map[string]string{
		"core/machine/machine/contract/delete.go": "package contract\n\nimport \"spwn.sh/core/kernel/call\"\n\nvar Delete = call.Declaration[In, Out]{Name: \"machines.delete\", Confirm: lost}\n",
	}},
}

func TestWhatTheCodeRulesLeaveAlone(t *testing.T) {
	for _, left := range leftAlone {
		files := sound()
		for name, content := range left.files {
			files[name] = content
		}
		if said := judgeOn(t, files, "")[left.rule]; len(said) != 0 {
			t.Errorf("%s refuses %s: %q", left.rule, left.keeps, said)
		}
	}
}
