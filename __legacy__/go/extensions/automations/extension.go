package automations

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/automations/contract"
	"spwn.sh/extensions/automations/internal/application"
	"spwn.sh/extensions/automations/internal/domain"
	"spwn.sh/extensions/automations/page"
)

// invariant: an automation is a job a machine's job manager starts by itself. The extension reads them and removes
// one of the machine's user, through the handle alone: it has no grant of root, so nothing it does runs as root; the
// files it reads and removes are the user's `~/Library/LaunchAgents` alone, through the one door of files; and its
// removal asks the label typed again before anything runs.
func Extension() extension.Extension {
	return extension.Extension{
		Name:    "automations",
		Summary: "See what a machine runs with no window, and remove what should not.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine, extension.HomeFiles},
		Home:    []string{domain.Folder},
		Calls: []extension.Call{
			extension.Bind(contract.List, application.List),
			extension.Bind(contract.Remove, application.Remove),
		},
		Commands: []extension.Command{
			{Call: contract.List.Name, On: extension.OnMachine, Bare: true, Far: true, Refuses: []string{"automations.no-job-manager", "automations.unreadable"}, Inputs: []extension.Input{
				{Name: "all", As: extension.AsSwitch},
			}},
			{Call: contract.Remove.Name, On: extension.OnMachine, Question: extension.Question{Title: "Remove this automation?", Detail: "The automation no longer runs on the machine.", Loses: "Its schedule and its history."}, Far: true, Plans: true, Names: true, Refuses: []string{"automations.not-yours", "automations.spwns-own", "automations.released", "automations.outside", "automations.no-job-manager", "automations.unreadable", "automations.not-removed"}, Inputs: []extension.Input{
				{Name: "label", As: extension.AsArgument, Takes: extension.TakesText, Grammar: extension.FreeGrammar, Required: true},
			}},
		},
		Pages: []extension.Page{{ID: "automations", Title: "Automations", Icon: extension.LayersIcon, Order: 6, Pattern: extension.Listing, Answers: contract.List.Name, Acts: []string{contract.Remove.Name}, Blocks: page.Automations}},
	}
}
