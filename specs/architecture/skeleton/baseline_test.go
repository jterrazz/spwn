package skeleton_test

import (
	"slices"
	"testing"

	"spwn.sh/specs/architecture/skeleton"
	"spwn.sh/specs/architecture/skeleton/analyzers"
)

func TestTheBaselineHoldsADebtAndRefusesOneThatIsPaid(t *testing.T) {
	proof := "primitives/board/internal/domain/now_test.go"
	files := sound()
	files[proof] = "package domain_test\n\nimport \"time\"\n\nvar started = time.Now()\n"
	files["laws/baseline.txt"] = "T-02 " + proof + " 1 S3-04 a timing proof\n"
	if said := judgeOn(t, files, "")["no proof reads the real clock"]; len(said) != 0 {
		t.Errorf("a debt the baseline names was said again: %q", said)
	}
	files[proof] = "package domain_test\n"
	want := []string{"baseline.txt: T-02 " + proof + " owes 1 and none remains: delete the line"}
	if said := judgeOn(t, files, "")["no proof reads the real clock"]; !slices.Equal(said, want) {
		t.Errorf("a debt that was paid answered %q", said)
	}
	files["laws/baseline.txt"] = "T-02 " + proof + "\n"
	if said := judgeOn(t, files, "")["no proof reads the real clock"]; len(said) != 1 {
		t.Errorf("a line with no count answered %q", said)
	}
}

func TestEveryAnalyzerIsARuleOfTheCatalogue(t *testing.T) {
	for _, analyzer := range analyzers.All {
		id := analyzers.ID(analyzer)
		if !slices.ContainsFunc(skeleton.Rules, func(rule skeleton.Rule) bool { return rule.ID == id }) {
			t.Errorf("%s: its analyzer %s is the rule of no row of the catalogue", id, analyzer.Name)
		}
	}
}
