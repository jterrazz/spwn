package skeleton_test

import (
	"strings"

	"spwn.sh/specs/architecture/skeleton"
)

// value: one way to cross a rule that reads commits: the rule, the crossing, and the history that makes it, as `git
// log` writes it.
type historical struct {
	rule   string
	breaks string
	log    string
}

const goldenRule = "a golden is rewritten by its flag alone"

// value: the history as the rule reads it: a commit whose hash opens with `old` was written before the rule existed.
func history(log string) []skeleton.Commit {
	return skeleton.ParseHistory(log, func(hash string) bool { return !strings.HasPrefix(hash, "old") })
}

var historyFixtures = []historical{
	{goldenRule, "a report edited by hand in a commit that says nothing of it", "\x1e1a\x1ffix(rules): a word\n\nIt is better.\x1f\n\nspecs/architecture/skeleton/reports/I-01.txt\nspecs/architecture/skeleton/i01_zone_order.go\n"},
	{goldenRule, "a golden file changed under a message that names another flag", "\x1e2b\x1ftest: a case\n\nGoldens: kept\x1f\n\napp/specs/stories/open.golden\n"},
	{goldenRule, "two commits, the second of which rewrites a golden unsaid", "\x1e3c\x1ffeat: one\x1f\n\ncore/a.go\n\x1e4d\x1ffeat: two\x1f\n\ncore/specs/__expected__/answer.json\n"},
	{goldenRule, "a commit made after the rule, beside one made before it, which rewrites a golden unsaid", "\x1enew5\x1ffix: after\x1f\n\nspecs/architecture/skeleton/reports/I-01.txt\n\x1eold6\x1fchore: before\x1f\n\nspecs/architecture/skeleton/reports/I-02.txt\n"},
}

// value: the histories the rule keeps: a rewrite that says so, a commit that changes no golden, and a golden rewritten
// unsaid before the rule existed.
var keptHistories = []string{
	"\x1e7e\x1ffeat(rules): a rule\n\nGoldens: rewritten with -update\x1f\n\nspecs/architecture/skeleton/reports/T-07.txt\n",
	"\x1e8f\x1ffeat: a file\x1f\n\ncore/a.go\ncore/reports.go\n",
	"\x1eold9\x1fchore: before the rule\x1f\n\nspecs/architecture/skeleton/reports/I-01.txt\n",
}
