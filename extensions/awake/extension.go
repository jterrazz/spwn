package awake

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "awake",
		Summary: "Keep a machine from sleeping while work runs on it, and say when it is kept.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Commands: []extension.Command{
			{Call: "awake.show", On: extension.OnMachine, Refuses: []string{}, Bare: true},
			{Call: "awake.keep", On: extension.OnMachine, Refuses: []string{}, Plans: true, Inputs: []extension.Input{
				{Name: "for", As: extension.AsArgument, Takes: extension.TakesDuration, Required: true},
				{Name: "lid", As: extension.AsSwitch},
				{Name: "battery", As: extension.AsSwitch},
			}},
			{Call: "awake.off", On: extension.OnMachine, Refuses: []string{}, Plans: true},
		},
		Outline: &extension.Outline{
			Calls: []string{"awake.show", "awake.keep", "awake.off"},
			Pages: []extension.Outlined{{ID: "awake", Title: "Awake", Icon: extension.SunIcon, Order: 5}},
		},
	}
}
