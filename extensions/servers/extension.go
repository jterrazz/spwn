package servers

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "servers",
		Summary: "Make a machine a server: one that is kept, reached from outside and brought back when it stops.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Commands: []extension.Command{
			{Call: "servers.list", On: extension.OnMachine, Bare: true, Far: true},
			{Call: "servers.enable", On: extension.OnMachine, Far: true, Plans: true},
			{Call: "servers.disable", On: extension.OnMachine, Far: true, Plans: true, Confirms: true},
		},
		Outline: &extension.Outline{
			Calls: []string{"servers.list", "servers.enable", "servers.disable"},
			Awaits: []string{
				"an extension enabled on some machines and not on others, which no concept of the API says",
			},
		},
	}
}
