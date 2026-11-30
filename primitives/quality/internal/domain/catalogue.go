package domain

import (
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"spwn.sh/primitives/quality/contract"
)

var id = regexp.MustCompile(`^([A-Z])-(\d{2})$`)

// invariant: a catalogue is sound when every family has one letter of its own, every rule an id of a declared family
// and a name no other rule has, and the rules come family by family, in the order of the families, each family by its
// numbers. A number is never taken twice.
func Sound[T any](families []contract.Family, rules []contract.Rule[T]) error {
	letters := map[string]int{}
	for at, family := range families {
		if len(family.Letter) != 1 || family.Letter[0] < 'A' || family.Letter[0] > 'Z' || family.Name == "" {
			return fmt.Errorf("the family %q is no capital letter with a name", family.Letter)
		}
		if _, taken := letters[family.Letter]; taken {
			return fmt.Errorf("the letter %s names two families", family.Letter)
		}
		letters[family.Letter] = at
	}
	names := map[string]string{}
	last, lastNumber := -1, 0
	for _, rule := range rules {
		parts := id.FindStringSubmatch(rule.ID)
		if parts == nil {
			return fmt.Errorf("%q: an id is the letter of a family, a dash and two digits", rule.ID)
		}
		family, declared := letters[parts[1]]
		if !declared {
			return fmt.Errorf("%s: no family has the letter %s", rule.ID, parts[1])
		}
		if rule.Name == "" || rule.Protects == "" || rule.Check == nil {
			return fmt.Errorf("%s: a rule says its name, what it protects, and has its check", rule.ID)
		}
		if other, taken := names[rule.Name]; taken {
			return fmt.Errorf("%s: its name is the name of %s", rule.ID, other)
		}
		names[rule.Name] = rule.ID
		number, _ := strconv.Atoi(parts[2])
		if family < last || family == last && number <= lastNumber {
			return fmt.Errorf("%s: the rules come family by family, each by its numbers", rule.ID)
		}
		last, lastNumber = family, number
	}
	return nil
}

// value: what each rule says of a tree, by its id.
func Judge[T any](rules []contract.Rule[T], tree T) map[string][]string {
	said := map[string][]string{}
	for _, rule := range rules {
		said[rule.ID] = rule.Check(tree)
	}
	return said
}

// value: the catalogue as a reader meets it: a heading per family that has a rule, then one line per rule, its id,
// its name, how many fixtures prove it bites, and what it protects.
func Page[T any](families []contract.Family, rules []contract.Rule[T], fixtures map[string]int) string {
	var b strings.Builder
	for _, family := range families {
		held := slices.DeleteFunc(slices.Clone(rules), func(rule contract.Rule[T]) bool { return !strings.HasPrefix(rule.ID, family.Letter+"-") })
		if len(held) == 0 {
			continue
		}
		fmt.Fprintf(&b, "\n### %s · %s\n\n", family.Letter, family.Name)
		for _, rule := range held {
			fmt.Fprintf(&b, "- **%s %s** (%d fixtures): %s.\n", rule.ID, rule.Name, fixtures[rule.ID], rule.Protects)
		}
	}
	return b.String()
}

var opening = regexp.MustCompile(`^-- (.+) --$`)

// invariant: the reports of a rule are written as one text: each opens with its crossing between two dashes on a line
// of its own, `-- <breaks> --`, then holds its report, one line each, so that reading what was written answers the
// same reports, line for line.
func Written(reports []contract.Report) string {
	var b strings.Builder
	for _, report := range reports {
		b.WriteString("-- " + report.Breaks + " --\n")
		for _, line := range report.Says {
			b.WriteString(line + "\n")
		}
	}
	return b.String()
}

func Read(text string) ([]contract.Report, error) {
	var reports []contract.Report
	for at, line := range strings.Split(strings.TrimSuffix(text, "\n"), "\n") {
		if parts := opening.FindStringSubmatch(line); parts != nil {
			reports = append(reports, contract.Report{Breaks: parts[1], Says: []string{}})
			continue
		}
		if len(reports) == 0 {
			if line == "" && text == "" {
				break
			}
			return nil, fmt.Errorf("line %d: a report opens with `-- <breaks> --`", at+1)
		}
		last := &reports[len(reports)-1]
		last.Says = append(last.Says, line)
	}
	return reports, nil
}
