package domain_test

import (
	"slices"
	"testing"

	"spwn.sh/primitives/quality/internal/domain"
)

func TestADebtIsALineThatNamesARuleAFileAndHowManyTimes(t *testing.T) {
	debts, err := domain.Owed("T-02 core/a_test.go 3\n\nT-05 core/b_test.go 1\n")
	if err != nil {
		t.Fatal(err)
	}
	if len(debts) != 2 {
		t.Fatalf("read %v", debts)
	}
	for _, refused := range []struct{ text, says string }{
		{"T-02 core/a_test.go\n", "line 1: a debt is `<rule> <file> <count>`"},
		{"T-02 core/a_test.go zero\n", "line 1: the count of a debt is a number above zero"},
		{"T-02 core/a_test.go 0\n", "line 1: the count of a debt is a number above zero"},
		{"T-02 b 1\nT-02 b 2\n", "line 2: the debt of T-02 in b is written twice"},
	} {
		if _, err := domain.Owed(refused.text); err == nil || err.Error() != refused.says {
			t.Errorf("%q: got %v, want %q", refused.text, err, refused.says)
		}
	}
}

func TestADebtHoldsTheFindingsItNamesAndNoOthers(t *testing.T) {
	debts, _ := domain.Owed("T-02 a_test.go 2\n")
	said := []string{"a_test.go:3: one", "a_test.go:9: two", "b_test.go:1: three"}
	if got := debts.Settle("T-02", said); !slices.Equal(got, []string{"b_test.go:1: three"}) {
		t.Errorf("settled as %q", got)
	}
	if got := debts.Settle("T-05", said); !slices.Equal(got, said) {
		t.Errorf("a debt of another rule held %q", got)
	}
}

func TestADebtThatGrowsIsNoDebtAndOneThatShrinksIsStale(t *testing.T) {
	debts, _ := domain.Owed("T-02 a_test.go 2\nT-02 c_test.go 1\n")
	grown := []string{"a_test.go:3: one", "a_test.go:9: two", "a_test.go:12: three", "c_test.go:1: x"}
	if got := debts.Settle("T-02", grown); !slices.Equal(got, grown[:3]) {
		t.Errorf("a file that owes more than it said answered %q", got)
	}
	shrunk := []string{"a_test.go:3: one", "c_test.go:1: x"}
	want := []string{"baseline.txt: T-02 a_test.go owes 2 and 1 remains: write 1"}
	if got := debts.Settle("T-02", shrunk); !slices.Equal(got, want) {
		t.Errorf("a debt that shrank answered %q", got)
	}
	gone := []string{"a_test.go:3: one", "a_test.go:9: two"}
	want = []string{"baseline.txt: T-02 c_test.go owes 1 and none remains: delete the line"}
	if got := debts.Settle("T-02", gone); !slices.Equal(got, want) {
		t.Errorf("a debt that was paid answered %q", got)
	}
}

func TestADebtHoldsAFileOnlyWhileItSaysNoMoreThanItOwes(t *testing.T) {
	debts, _ := domain.Owed("T-02 a_test.go 2\n")
	for _, held := range []struct {
		id, file string
		said     int
		holds    bool
	}{
		{"T-02", "a_test.go", 1, true},
		{"T-02", "a_test.go", 2, true},
		{"T-02", "a_test.go", 3, false},
		{"T-02", "b_test.go", 1, false},
		{"T-05", "a_test.go", 1, false},
	} {
		if got := debts.Holds(held.id, held.file, held.said); got != held.holds {
			t.Errorf("%v: got %v", held, got)
		}
	}
}
