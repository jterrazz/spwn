package skeleton_test

import (
	"testing"

	"spwn.sh/specs/architecture/skeleton"
)

// value: what the code rules leave alone: each is the sound tree with one more file that only looks like a crossing.
var leftAlone = []struct {
	rule  string
	keeps string
	files map[string]string
}{
	{"root is reached through one port", "a repair that tells the owner the line to type", map[string]string{
		"primitives/board/internal/infrastructure/files/told.go": "package files\n\nvar told = failure.Mode{Repair: \"run `sudo reboot` yourself\"}\n",
	}},
	{"root is reached through one port", "an adapter of the port, which runs sudo", map[string]string{
		"core/engine/system/internal/infrastructure/root/other.go": "package root\n\nconst other = \"/usr/bin/sudo\"\n",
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
		"core/machine/machine/specs/own_test.go": "package specs_test\n\nfunc TestOwn(t *testing.T) {\n\tcheck(t, \"machine.own: dev\")\n}\n",
	}},
	{"a destructive call declares its confirmation", "a deletion that states what is lost", map[string]string{
		"core/machine/machine/contract/delete.go": "package contract\n\nimport (\n\t\"spwn.sh/core/kernel/call\"\n\t\"spwn.sh/core/kernel/confirmation\"\n)\n\nvar Delete = call.Declaration[In, Out]{Name: \"machines.delete\", Confirm: lost}\n\nfunc lost(in In) confirmation.Action {\n\treturn confirmation.Action{Consequence: \"the machine\"}\n}\n",
	}},
	{"no proof reads or names the owner's home", "a proof that hands a child a home made for it", map[string]string{
		"primitives/board/internal/domain/home_test.go": "package domain_test\n\nfunc TestHome(t *testing.T) {\n\tt.Setenv(\"HOME\", t.TempDir())\n}\n",
	}},
	{"no proof reads or names the owner's home", "a program of the specs folder at the root, which is no proof", map[string]string{
		"specs/systems/model.go": "package systems\n\nconst home = \"/home/admin\"\n",
	}},
	{"no proof reads the real clock", "a proof handed its clock, which only names durations", map[string]string{
		"primitives/board/internal/domain/late_test.go": "package domain_test\n\nimport \"time\"\n\nconst day = 24 * time.Hour\n\nfunc TestLate(t *testing.T) {\n\tnow := clock.Now()\n\t_ = now.Add(day)\n}\n",
	}},
	{"no proof reads the real clock", "a program of the specs folder at the root that reads the clock", map[string]string{
		"specs/real/attest.go": "package real\n\nimport \"time\"\n\nvar made = time.Now()\n",
	}},
	{"no test is skipped", "a test that names a variable skipped and calls nothing", map[string]string{
		"primitives/board/internal/domain/names_test.go": "package domain_test\n\nfunc TestNames(t *testing.T) {\n\tskipped := 0\n\t_ = skipped\n}\n",
	}},
	{"no proof retries and none tolerates", "a count of times that reads an error text and fails nothing", map[string]string{
		"primitives/board/internal/domain/texts_test.go": "package domain_test\n\nfunc TestTexts(t *testing.T) {\n\tfor range 3 {\n\t\t_ = err.Error()\n\t}\n}\n",
	}},
	{"a code is declared once", "two modes of two codes, each spelled once", map[string]string{
		"core/machine/machine/contract/two.go": "package contract\n\nimport \"spwn.sh/core/kernel/failure\"\n\nvar One = failure.Mode{Code: \"machine.one\", When: \"a\", Repair: \"b\"}\n\nvar Two = failure.Mode{Code: \"machine.two\", When: \"a\", Repair: \"b\"}\n",
	}},
	{"no bare error crosses a contract", "an application that returns a mode of its unit", map[string]string{
		"core/machine/machine/internal/application/start.go": "package application\n\nimport \"spwn.sh/core/kernel/failure\"\n\nfunc start() error {\n\treturn failure.Unexpected.Of(\"it\")\n}\n",
	}},
	{"no bare error crosses a contract", "a proof of an application that builds a bare error", map[string]string{
		"core/machine/machine/internal/application/start_test.go": "package application_test\n\nimport \"errors\"\n\nfunc broken() error {\n\treturn errors.New(\"it\")\n}\n",
	}},
	{"a secret is never printed", "the length of a secret, printed beside its type", map[string]string{
		"core/kernel/secret/secret.go":                      secretUnit,
		"core/machine/machine/internal/application/size.go": "package application\n\nimport (\n\t\"fmt\"\n\n\t\"spwn.sh/core/kernel/secret\"\n)\n\nfunc size(t secret.Token) string {\n\treturn fmt.Sprint(len(string(t)))\n}\n",
	}},
	{"no fixture carries a secret", "a stand-in in a recorded session", map[string]string{
		"primitives/board/specs/gatewaytest/golden/session.json": "{\"token\": \"***\"}\n",
	}},
	{"a retired word stays retired", "names that only hold the letters of retired words", map[string]string{
		"primitives/board/internal/domain/letters.go": "package domain\n\nvar daemonless = 1\n\nvar Packaged = 2\n",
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

func TestWhatTheHistoryRuleLeavesAlone(t *testing.T) {
	for _, log := range keptHistories {
		tree := loaded(t, sound(), "")
		tree.History = history(log)
		for _, rule := range skeleton.Rules {
			if rule.ID == "T-07" {
				if said := rule.Check(tree); len(said) != 0 {
					t.Errorf("T-07 refuses %q: %q", log, said)
				}
			}
		}
	}
}
