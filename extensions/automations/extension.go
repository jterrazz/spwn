package automations

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "automations",
		Summary: "See what a machine runs with no window, and remove what should not.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Commands: []extension.Command{
			{Call: "automations.list", On: extension.OnMachine, Refuses: []string{}, Bare: true, Far: true, Inputs: []extension.Input{
				{Name: "all", As: extension.AsSwitch},
			}},
			{Call: "automations.remove", On: extension.OnMachine, Refuses: []string{}, Question: extension.Question{Title: "Remove this automation?", Detail: "The automation no longer runs on the machine.", Loses: "Its schedule and its history."}, Far: true, Plans: true, Confirms: true, Inputs: []extension.Input{
				{Name: "label", As: extension.AsArgument, Takes: extension.TakesText, Grammar: extension.FreeGrammar, Required: true},
			}},
		},
		Outline: &extension.Outline{
			Calls: []string{"automations.list", "automations.remove"},
			Pages: []extension.Outlined{{ID: "automations", Title: "Automations", Icon: extension.LayersIcon, Order: 6}},
		},
	}
}
