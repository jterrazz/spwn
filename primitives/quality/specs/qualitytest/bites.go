package qualitytest

import (
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/primitives/quality"
	"spwn.sh/primitives/quality/contract"
)

// value: one way to cross a rule: the id of the rule it crosses, the crossing in plain words, and the tree that makes
// it, built when it is judged.
type Fixture[T any] struct {
	Rule   string
	Breaks string
	Tree   func(t *testing.T) T
}

// invariant: every rule of a sound catalogue bites, and says exactly what it said: the sound tree is refused by none,
// every rule has a fixture, and what a rule says of each of its fixtures is, line for line, the report kept in
// `<folder>/<id>.txt`, a file no rule lacks and none but a rule has. With update, the reports are written again from
// what the rules say, and a reader sees the change in the diff.
func Bites[T any](t *testing.T, families []contract.Family, rules []contract.Rule[T], sound T, fixtures []Fixture[T], folder string, update bool) {
	t.Helper()
	if err := quality.Sound(families, rules); err != nil {
		t.Fatal(err)
	}
	for id, said := range quality.Judge(rules, sound) {
		if len(said) > 0 {
			t.Errorf("%s refuses the sound tree: %q", id, said)
		}
	}
	reports := map[string][]contract.Report{}
	for _, fixture := range fixtures {
		at := slices.IndexFunc(rules, func(rule contract.Rule[T]) bool { return rule.ID == fixture.Rule })
		if at < 0 {
			t.Errorf("%q: a fixture of no rule", fixture.Breaks)
			continue
		}
		if slices.ContainsFunc(reports[fixture.Rule], func(r contract.Report) bool { return r.Breaks == fixture.Breaks }) {
			t.Errorf("%s: two fixtures break %q", fixture.Rule, fixture.Breaks)
		}
		said := rules[at].Check(fixture.Tree(t))
		if len(said) == 0 {
			t.Errorf("%s does not refuse %s", fixture.Rule, fixture.Breaks)
		}
		reports[fixture.Rule] = append(reports[fixture.Rule], contract.Report{Breaks: fixture.Breaks, Says: append([]string{}, said...)})
	}
	for _, rule := range rules {
		file := filepath.Join(folder, rule.ID+".txt")
		if len(reports[rule.ID]) == 0 {
			t.Errorf("%s has no fixture that proves it bites", rule.ID)
			continue
		}
		written := quality.Written(reports[rule.ID])
		if update {
			if err := os.WriteFile(file, []byte(written), 0o644); err != nil {
				t.Fatal(err)
			}
			continue
		}
		kept, err := os.ReadFile(file)
		if err != nil {
			t.Errorf("%s: its reports are not kept: %v", rule.ID, err)
			continue
		}
		if string(kept) != written {
			t.Errorf("%s says otherwise than %s:\n%s", rule.ID, file, differ(string(kept), written))
		}
	}
	entries, _ := os.ReadDir(folder)
	for _, entry := range entries {
		id := strings.TrimSuffix(entry.Name(), ".txt")
		if !slices.ContainsFunc(rules, func(rule contract.Rule[T]) bool { return rule.ID == id }) {
			t.Errorf("%s: the reports of no rule", filepath.Join(folder, entry.Name()))
		}
	}
}

func differ(kept, said string) string {
	k, s := strings.Split(kept, "\n"), strings.Split(said, "\n")
	for i := range max(len(k), len(s)) {
		var a, b string
		if i < len(k) {
			a = k[i]
		}
		if i < len(s) {
			b = s[i]
		}
		if a != b {
			return fmt.Sprintf("line %d:\n  kept: %s\n  says: %s", i+1, a, b)
		}
	}
	return ""
}
