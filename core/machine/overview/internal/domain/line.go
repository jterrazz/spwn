package domain

import "spwn.sh/core/machine/overview/contract"

// invariant: a page whose line cannot be read still says one, so that the menu bar never shows a hole.
func Unsaid(page, title string, cause error) contract.Line {
	return contract.Line{Page: page, Title: title, Says: "could not be read: " + cause.Error()}
}
