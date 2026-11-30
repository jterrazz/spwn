package skeleton_test

// value: one way to cross a rule that reads commits: the rule, the crossing, and the history that makes it, as `git log`
// writes it.
type historical struct {
	rule   string
	breaks string
	log    string
}

const goldenRule = "a golden is rewritten by its flag alone"

var historyFixtures = []historical{
	{goldenRule, "a report edited by hand in a commit that says nothing of it", "\x1efix(rules): a word\n\nIt is better.\x1f\n\nspecs/architecture/skeleton/reports/I-01.txt\nspecs/architecture/skeleton/i01_zone_order.go\n"},
	{goldenRule, "a golden file changed under a message that names another flag", "\x1etest: a case\n\nGoldens: kept\x1f\n\napp/specs/stories/open.golden\n"},
	{goldenRule, "two commits, the second of which rewrites a golden unsaid", "\x1efeat: one\x1f\n\ncore/a.go\n\x1efeat: two\x1f\n\ncore/specs/__expected__/answer.json\n"},
}

// value: the histories the rule keeps: a rewrite that says so, and a commit that changes no golden.
var keptHistories = []string{
	"\x1efeat(rules): a rule\n\nGoldens: rewritten with -update\x1f\n\nspecs/architecture/skeleton/reports/T-07.txt\n",
	"\x1efeat: a file\x1f\n\ncore/a.go\ncore/reports.go\n",
}
