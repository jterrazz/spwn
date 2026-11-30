package domain_test

import (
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

// value: every text of at most four lines, each line `a` or `b`, the empty text first.
func every() []string {
	texts := []string{""}
	grown := []string{""}
	for range 4 {
		var next []string
		for _, text := range grown {
			for _, line := range []string{"a", "b"} {
				next = append(next, strings.TrimPrefix(text+"\n"+line, "\n"))
			}
		}
		texts, grown = append(texts, next...), next
	}
	return texts
}

// value: every pair of those texts, as a case of the proofs below.
func pairs() [][2]string {
	var all [][2]string
	for _, from := range every() {
		for _, to := range every() {
			all = append(all, [2]string{from, to})
		}
	}
	return all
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

func split(text string) []string {
	if text == "" {
		return nil
	}
	return strings.Split(text, "\n")
}

// invariant: on every input the script keeps as many lines as the full table does, so it is as short, and it turns the
// first text into the second.
func TestTheScriptIsAsShortAsTheFullTablesOnEveryInput(t *testing.T) {
	for _, pair := range pairs() {
		from, to := pair[0], pair[1]
		script := domain.Diff(from, to)
		full := domain.Table(split(from), split(to))
		a, b := sides(script)
		if kept(script) != kept(full) || a != from || b != to {
			t.Errorf("%q to %q:\n%s\nthe full table draws\n%s", from, to, domain.Drawn(script), domain.Drawn(full))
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
	for _, pair := range pairs() {
		from, to := pair[0], pair[1]
		reversed := domain.Reversed(domain.Diff(from, to))
		a, b := sides(reversed)
		if a != to || b != from || !goneFirst(reversed) {
			t.Errorf("%q to %q reversed turns %q into %q:\n%s", from, to, a, b, domain.Drawn(reversed))
		}
	}
}

func goneFirst(script []domain.Line) bool {
	for i := 1; i < len(script); i++ {
		if script[i-1].Op == domain.Come && script[i].Op == domain.Gone {
			return false
		}
	}
	return true
}
