package domain

import "spwn.sh/core/machine/overview/contract"

// invariant: a check that cannot be read is itself a finding, shown alone: it never fails the page, and never hides
// what the other checks found.
// invariant: a glance that cannot be read still says its line, so that the menu bar never shows a hole.
func Unsaid(glance, title string, cause error) contract.Line {
	return contract.Line{Glance: glance, Title: title, Says: "could not be read: " + cause.Error()}
}

func Unread(check string, cause error) contract.Finding {
	return contract.Finding{
		Check:  check,
		Says:   "this check could not be read: " + cause.Error(),
		Repair: "read the overview again, and report the check if it stays unread",
	}
}
