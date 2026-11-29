package automations

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "automations",
		Summary: "See what a machine runs with no window, and remove what should not.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Commands: []extension.Command{
			{Call: "automations.list", On: extension.OnMachine, Bare: true, Far: true, Inputs: []extension.Input{
				{Name: "all", As: extension.AsSwitch},
			}},
			{Call: "automations.remove", On: extension.OnMachine, Far: true, Plans: true, Confirms: true, Inputs: []extension.Input{
				{Name: "label", As: extension.AsArgument, Takes: extension.TakesText, Grammar: extension.FreeGrammar, Required: true},
			}},
		},
		Outline: &extension.Outline{
			Calls: []string{"automations.list", "automations.remove"},
			Pages: []string{"automations"},
		},
	}
}
