package domain_test

import (
	"slices"
	"testing"

	"spwn.sh/primitives/quality/contract"
	"spwn.sh/primitives/quality/internal/domain"
)

var families = []contract.Family{{Letter: "I", Name: "imports"}, {Letter: "V", Name: "vocabulary"}}

func rule(id, name string) contract.Rule[string] {
	return contract.Rule[string]{ID: id, Name: name, Protects: "it", Check: func(string) []string { return nil }}
}

func TestACatalogueComesFamilyByFamilyEachByItsNumbers(t *testing.T) {
	if err := domain.Sound(families, []contract.Rule[string]{rule("I-01", "a"), rule("I-03", "b"), rule("V-01", "c")}); err != nil {
		t.Fatal(err)
	}
	for _, refused := range []struct {
		rules []contract.Rule[string]
		says  string
	}{
		{[]contract.Rule[string]{rule("V-01", "a"), rule("I-01", "b")}, "I-01: the rules come family by family, each by its numbers"},
		{[]contract.Rule[string]{rule("I-02", "a"), rule("I-01", "b")}, "I-01: the rules come family by family, each by its numbers"},
		{[]contract.Rule[string]{rule("I-01", "a"), rule("I-01", "b")}, "I-01: the rules come family by family, each by its numbers"},
		{[]contract.Rule[string]{rule("X-01", "a")}, "X-01: no family has the letter X"},
		{[]contract.Rule[string]{rule("I-1", "a")}, `"I-1": an id is the letter of a family, a dash and two digits`},
		{[]contract.Rule[string]{rule("I-01", "a"), rule("I-02", "a")}, "I-02: its name is the name of I-01"},
	} {
		if err := domain.Sound(families, refused.rules); err == nil || err.Error() != refused.says {
			t.Errorf("%v: got %v, want %q", refused.rules, err, refused.says)
		}
	}
}

func TestReportsReadAsTheyWereWritten(t *testing.T) {
	reports := []contract.Report{{Breaks: "two sentences", Says: []string{"a: one", "b: two"}}, {Breaks: "nothing said", Says: []string{}}}
	text := domain.Written(reports)
	if text != "-- two sentences --\na: one\nb: two\n-- nothing said --\n" {
		t.Fatalf("written as %q", text)
	}
	read, err := domain.Read(text)
	if err != nil || !slices.EqualFunc(read, reports, func(a, b contract.Report) bool { return a.Breaks == b.Breaks && slices.Equal(a.Says, b.Says) }) {
		t.Fatalf("read back as %v, %v", read, err)
	}
	if _, err := domain.Read("a line before any crossing\n"); err == nil || err.Error() != "line 1: a report opens with `-- <breaks> --`" {
		t.Fatalf("a stray line: %v", err)
	}
}
