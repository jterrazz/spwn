package overview

import (
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/overview/contract"
	"spwn.sh/core/machine/overview/internal/application"
)

// invariant: the core takes its own place on a machine the way an extension does: this page is a `Page` like any
// other, drawn by code, and the brick is handed every check the program was given and every page that says a line.
func Compose(checks []extension.Check, briefs []extension.Page) extension.Extension {
	overviews := application.Overviews{Checks: checks, Briefs: briefs}
	return extension.Extension{
		Name:    "overview",
		Summary: "One read of everything a machine needs from its owner.",
		Calls: []extension.Call{
			extension.Bind(contract.Read, overviews.Read),
			extension.Bind(contract.Brief, overviews.Brief),
		},
		Pages: []extension.Page{{ID: "overview", Title: "Overview", Icon: extension.GridIcon, Order: 1, Pattern: extension.Dashboard, Answers: contract.Read.Name, Code: "overview"}},
	}
}
