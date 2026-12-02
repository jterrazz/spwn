package domain

import (
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// value: what a repository still owes a rule, by the rule and the file: how many crossings of it the file keeps, each
// a line of the baseline.
type Debts map[string]int

var lot = regexp.MustCompile(`^S\d-\d+[a-z]?$`)

// invariant: a debt is one line, `<rule> <file> <count> <lot> <reason>`, naming the lot that owes its repayment and why it is owed; the baseline only shrinks: a file that crosses a rule
// more than its line says owes nothing to it, and a line that says more than the file crosses is itself refused.
func Owed(baseline string) (Debts, error) {
	debts := Debts{}
	for at, line := range strings.Split(baseline, "\n") {
		if line == "" {
			continue
		}
		parts := strings.Fields(line)
		if len(parts) < 5 {
			return nil, fmt.Errorf("line %d: a debt is `<rule> <file> <count> <lot> <reason>`", at+1)
		}
		count, err := strconv.Atoi(parts[2])
		if err != nil || count < 1 {
			return nil, fmt.Errorf("line %d: the count of a debt is a number above zero", at+1)
		}
		if !lot.MatchString(parts[3]) {
			return nil, fmt.Errorf("line %d: the owner of a debt is a lot, as `S4-09`", at+1)
		}
		key := parts[0] + " " + parts[1]
		if _, written := debts[key]; written {
			return nil, fmt.Errorf("line %d: the debt of %s in %s is written twice", at+1, parts[0], parts[1])
		}
		debts[key] = count
	}
	return debts, nil
}

// value: what a rule says once its debts are held: the findings of the files that owe it nothing or more than they
// owe, and a line of the baseline that is no longer true.
func (d Debts) Settle(id string, said []string) []string {
	crossings := map[string]int{}
	for _, line := range said {
		file, _, _ := strings.Cut(line, ":")
		crossings[file]++
	}
	var kept, stale []string
	for _, line := range said {
		file, _, _ := strings.Cut(line, ":")
		if owed, has := d[id+" "+file]; !has || crossings[file] > owed {
			kept = append(kept, line)
		}
	}
	for key, owed := range d {
		rule, file, _ := strings.Cut(key, " ")
		if rule != id {
			continue
		}
		switch said := crossings[file]; {
		case said == 0:
			stale = append(stale, fmt.Sprintf("baseline.txt: %s %s owes %d and none remains: delete the line", id, file, owed))
		case said < owed:
			stale = append(stale, fmt.Sprintf("baseline.txt: %s %s owes %d and %d remains: write %d", id, file, owed, said, said))
		}
	}
	slices.Sort(stale)
	return append(kept, stale...)
}

// value: whether the baseline owes a rule the crossings a file makes of it: a file that crosses it more than its
// line says owes nothing.
func (d Debts) Holds(id, file string, said int) bool {
	owed, has := d[id+" "+file]
	return has && said <= owed
}
