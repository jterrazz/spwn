package overview

import (
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/overview/contract"
	"spwn.sh/core/machine/overview/internal/application"
)

// invariant: the core takes its own place on a machine the way an extension does: this tab is a `Tab` like any
// other, and the brick is handed every check the program was given.
func Compose(checks []extension.Check) extension.Extension {
	overviews := application.Overviews{Checks: checks}
	return extension.Extension{
		Name:    "overview",
		Summary: "One read of everything a machine needs from its owner.",
		Calls:   []extension.Call{extension.Bind(contract.Read, overviews.Read)},
		Tabs:    []extension.Tab{{ID: "overview", Title: "Overview", Answers: contract.Read.Name, Display: "overview"}},
	}
}
