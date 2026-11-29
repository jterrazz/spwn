package domain

import (
	"cmp"
	"slices"

	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/kernel/failure"
)

// invariant: what a check found ranks before a check that could not be read, since a found need carries a repair the
// owner can make now; within each, the needs keep the order of the machines, then of the checks, as they were given.
func Ranked(needs []contract.Need) []contract.Need {
	ranked := slices.Clone(needs)
	slices.SortStableFunc(ranked, func(a, b contract.Need) int {
		return cmp.Compare(rank(a), rank(b))
	})
	return ranked
}

func rank(need contract.Need) int {
	if need.Unread {
		return 1
	}
	return 0
}

// invariant: every machine that is there is counted, in the order it was listed, a machine that needs nothing too.
func Counted(machines []string, needs []contract.Need) []contract.Count {
	counts := make([]contract.Count, len(machines))
	for i, machine := range machines {
		counts[i] = contract.Count{Machine: machine, Needs: len(slices.DeleteFunc(slices.Clone(needs), func(need contract.Need) bool { return need.Machine != machine }))}
	}
	return counts
}

// invariant: a check that cannot be read is itself a need of its machine: it never fails the list, and never hides
// what the other checks found.
func Unread(machine, check string, cause error) contract.Need {
	return contract.Need{
		Machine: machine,
		Check:   check,
		Says:    "this check could not be read: " + failure.From(cause).Mode.When,
		Repair:  "list what needs you again, and report the check if it stays unread",
		Unread:  true,
	}
}
