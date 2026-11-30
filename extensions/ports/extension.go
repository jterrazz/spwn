package ports

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	port := extension.Input{Name: "port", As: extension.AsArgument, Takes: extension.TakesNumber, Required: true}
	return extension.Extension{
		Name:    "ports",
		Summary: "See what listens on a machine, and share a port beyond it.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Commands: []extension.Command{
			{Call: "ports.list", On: extension.OnMachine, Refuses: []string{}, Bare: true, Far: true, Inputs: []extension.Input{
				{Name: "all", As: extension.AsSwitch},
			}},
			{Call: "ports.share", On: extension.OnMachine, Refuses: []string{}, Far: true, Plans: true, Inputs: []extension.Input{
				port,
				{Name: "to", As: extension.AsOption, Takes: extension.TakesText, Grammar: extension.AddressGrammar},
			}},
			{Call: "ports.unshare", On: extension.OnMachine, Refuses: []string{}, Far: true, Plans: true, Inputs: []extension.Input{port}},
			{Call: "ports.declare", On: extension.OnMachine, Refuses: []string{}, Far: true, Plans: true, Inputs: []extension.Input{
				port,
				{Name: "via", As: extension.AsOption, Takes: extension.TakesText, Grammar: extension.FreeGrammar, Required: true},
				{Name: "url", As: extension.AsOption, Takes: extension.TakesURL},
			}},
			{Call: "ports.undeclare", On: extension.OnMachine, Refuses: []string{}, Far: true, Plans: true, Inputs: []extension.Input{port}},
			{Call: "ports.https", On: extension.OnMachine, Refuses: []string{}, Far: true, Plans: true, Inputs: []extension.Input{
				{Name: "state", As: extension.AsArgument, Among: []string{"on", "off"}, Required: true},
			}},
		},
		Outline: &extension.Outline{
			Calls: []string{"ports.list", "ports.share", "ports.unshare", "ports.declare", "ports.undeclare", "ports.https"},
			Pages: []extension.Outlined{{ID: "ports", Title: "Ports", Icon: extension.ArrowsIcon, Order: 3}},
			Awaits: []string{
				"a way to reach a port from outside the machine, given by a technology: the local network, a private network, a tunnel",
				"the ports declared for a machine, which are a key of its Machinefile and no record of this extension; what it reserved is a history of it, and a history that outlives a change of its shape is no concept yet",
			},
		},
	}
}
