package quality

import (
	"spwn.sh/primitives/quality/contract"
	"spwn.sh/primitives/quality/internal/domain"
)

// invariant: all a repository knows of the engine: a catalogue of its own rules, held sound, judged on its tree, and
// written as a page; the reports of a rule's fixtures, written and read as one text.
func Sound[T any](families []contract.Family, rules []contract.Rule[T]) error {
	return domain.Sound(families, rules)
}

func Judge[T any](rules []contract.Rule[T], tree T) map[string][]string {
	return domain.Judge(rules, tree)
}

func Page[T any](families []contract.Family, rules []contract.Rule[T], fixtures map[string]int) string {
	return domain.Page(families, rules, fixtures)
}

func Written(reports []contract.Report) string { return domain.Written(reports) }

func Read(text string) ([]contract.Report, error) { return domain.Read(text) }

// value: the debts a repository still owes its rules, read from its baseline.
type Debts = domain.Debts

func Owed(baseline string) (Debts, error) { return domain.Owed(baseline) }
