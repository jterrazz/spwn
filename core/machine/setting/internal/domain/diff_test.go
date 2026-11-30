package domain_test

import (
	"math/rand/v2"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/machine/setting/internal/domain"
)

func TestADiffDrawsWhatIsGoneBeforeWhatComes(t *testing.T) {
	got := domain.Drawn(domain.Diff("a\nb\nc\n", "a\nB\nc\nd\n"))
	if want := " a\n-b\n+B\n c\n+d\n"; got != want {
		t.Errorf("got\n%s\nwant\n%s", got, want)
	}
}

func random(r *rand.Rand) string {
	var lines []string
	for range r.IntN(12) {
		lines = append(lines, string(rune('a'+r.IntN(3))))
	}
	return strings.Join(lines, "\n")
}

func sides(script []domain.Line) (string, string) {
	var from, to []string
	for _, line := range script {
		if line.Op != domain.Come {
			from = append(from, line.Text)
		}
		if line.Op != domain.Gone {
			to = append(to, line.Text)
		}
	}
	return strings.Join(from, "\n"), strings.Join(to, "\n")
}

func kept(script []domain.Line) int {
	return len(slices.DeleteFunc(slices.Clone(script), func(l domain.Line) bool { return l.Op != domain.Same }))
}

// invariant: on every input the script keeps as many lines as the full table does, so it is as short, and it turns the
// first text into the second.
func TestTheScriptIsAsShortAsTheFullTablesOnEveryInput(t *testing.T) {
	r := rand.New(rand.NewPCG(7, 30))
	for range 2000 {
		from, to := random(r), random(r)
		script := domain.Diff(from, to)
		full := domain.Table(strings.Split(from, "\n"), strings.Split(to, "\n"))
		if from == "" || to == "" {
			full = domain.Diff(from, to)
		}
		if kept(script) != kept(full) {
			t.Fatalf("%q to %q:\n%s\nthe full table draws\n%s", from, to, domain.Drawn(script), domain.Drawn(full))
		}
		if a, b := sides(script); a != from || b != to {
			t.Fatalf("%q to %q: the script turns %q into %q", from, to, a, b)
		}
	}
}

// invariant: a one-line edit of a long file costs no table: the lines both open and end with never enter it.
func TestAOneLineEditOfALongFileCostsNoTable(t *testing.T) {
	long := strings.Repeat("line\n", 50000)
	script := domain.Diff(long+"old\n"+long, long+"new\n"+long)
	if len(script) != 100002 || script[50000] != (domain.Line{Op: domain.Gone, Text: "old"}) || script[50001] != (domain.Line{Op: domain.Come, Text: "new"}) {
		t.Errorf("the edit is drawn in %d lines", len(script))
	}
}

// invariant: the reversed diff is the diff drawn the other way: it turns the second text into the first, its lines gone
// first at each change.
func TestAReversedDiffIsTheDiffDrawnTheOtherWay(t *testing.T) {
	r := rand.New(rand.NewPCG(11, 30))
	for range 1000 {
		from, to := random(r), random(r)
		reversed := domain.Reversed(domain.Diff(from, to))
		if a, b := sides(reversed); a != to || b != from {
			t.Fatalf("%q to %q reversed turns %q into %q", from, to, a, b)
		}
		for i := 1; i < len(reversed); i++ {
			if reversed[i-1].Op == domain.Come && reversed[i].Op == domain.Gone {
				t.Fatalf("%q to %q reversed draws a line come before a line gone:\n%s", from, to, domain.Drawn(reversed))
			}
		}
	}
}
