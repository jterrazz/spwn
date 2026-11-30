package awake

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/awake/contract"
	"spwn.sh/extensions/awake/internal/application"
	"spwn.sh/extensions/awake/page"
)

func Extension() extension.Extension {
	awake := application.New()
	return extension.Extension{
		Name:    "awake",
		Summary: "Keep a machine from sleeping while work runs on it, and say when it is kept.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls: []extension.Call{
			extension.Bind(contract.Show, awake.Show),
			extension.Bind(contract.Keep, awake.Keep),
			extension.Bind(contract.Off, awake.Off),
		},
		Commands: []extension.Command{
			{Call: contract.Show.Name, On: extension.OnMachine, Bare: true, Far: true, Refuses: []string{"awake.follows-its-mac", "awake.not-a-mac", "awake.unreadable"}},
			{Call: contract.Keep.Name, On: extension.OnMachine, Plans: true, Far: true, Refuses: []string{"awake.follows-its-mac", "awake.out-of-bounds", "awake.lid-needs-permission", "awake.no-battery", "awake.unplugged", "awake.battery-low", "awake.not-a-mac", "awake.unreadable"}, Inputs: []extension.Input{
				{Name: "for", As: extension.AsArgument, Takes: extension.TakesDuration, Required: true},
				{Name: "lid", As: extension.AsSwitch},
				{Name: "battery", As: extension.AsSwitch},
			}},
			{Call: contract.Off.Name, On: extension.OnMachine, Plans: true, Far: true, Refuses: []string{"awake.follows-its-mac", "awake.not-kept", "awake.not-a-mac", "awake.unreadable"}},
		},
		Pages:     []extension.Page{{ID: "awake", Title: "Awake", Icon: extension.SunIcon, Order: 5, Pattern: extension.Dashboard, Answers: contract.Show.Name, Blocks: page.Awake, Brief: awake.Brief}},
		Jobs:      []extension.Job{{Name: "guard", Run: awake.Guard}},
		Histories: []extension.History{{Name: application.Ends, Description: "Why each keep-awake of the machine ended.", Keeps: 50}},
	}
}
