package servers

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "servers",
		Summary: "Make a machine a server: one that is kept, reached from outside and brought back when it stops.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Commands: []extension.Command{
			{Call: "servers.list", On: extension.OnMachine, Refuses: []string{}, Bare: true, Far: true},
			{Call: "servers.enable", On: extension.OnMachine, Refuses: []string{}, Far: true, Plans: true, Inputs: []extension.Input{
				{Name: "check", As: extension.AsOption, Takes: extension.TakesText, Grammar: extension.FreeGrammar},
			}},
			{Call: "servers.disable", On: extension.OnMachine, Refuses: []string{}, Question: extension.Question{Title: "Disable this server?", Detail: "The server is stopped and no longer starts with the machine.", Loses: "The connections open to it."}, Far: true, Plans: true, Confirms: true},
		},
		Outline: &extension.Outline{
			Calls: []string{"servers.list", "servers.enable", "servers.disable"},
			Awaits: []string{
				"an extension switched on for some machines and not for others, which no concept of the API says: one read, whether it is on for the machine a call is for, and one fact, kept by the engine and declared under a key of the Machinefile",
				"what watches a server, which is part of that one fact and no record of this extension; how long a server stayed up is a history of it, and a history that outlives a change of its shape is no concept yet",
			},
		},
	}
}
