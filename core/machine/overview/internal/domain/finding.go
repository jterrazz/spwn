package domain

import "spwn.sh/core/machine/overview/contract"

// invariant: a check that cannot be read is itself a finding, shown alone: it never fails the page, and never hides
// what the other checks found.
func Unread(check string, cause error) contract.Finding {
	return contract.Finding{
		Check:  check,
		Says:   "this check could not be read: " + cause.Error(),
		Repair: "read the overview again, and report the check if it stays unread",
	}
}
