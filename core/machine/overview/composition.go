package overview

import (
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/overview/contract"
	"spwn.sh/core/machine/overview/internal/application"
)

// invariant: the core takes its own place on a machine the way an extension does: this tab is a `Tab` like any
// other, and the brick is handed every check and every glance the program was given.
func Compose(checks []extension.Check, glances []extension.Glance) extension.Extension {
	overviews := application.Overviews{Checks: checks, Glances: glances}
	return extension.Extension{
		Name:    "overview",
		Summary: "One read of everything a machine needs from its owner.",
		Calls: []extension.Call{
			extension.Bind(contract.Read, overviews.Read),
			extension.Bind(contract.Glance, overviews.Glance),
		},
		Tabs:    []extension.Tab{{ID: "overview", Title: "Overview", Answers: contract.Read.Name, Display: "overview"}},
	}
}
