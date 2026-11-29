package ports

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "ports",
		Summary: "See what listens on a machine, and share a port beyond it.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Commands: []extension.Command{
			{Call: "ports.list", On: extension.OnMachine, Bare: true, Far: true},
			{Call: "ports.share", On: extension.OnMachine, Far: true, Plans: true},
			{Call: "ports.unshare", On: extension.OnMachine, Far: true, Plans: true},
			{Call: "ports.declare", On: extension.OnMachine, Far: true, Plans: true},
			{Call: "ports.undeclare", On: extension.OnMachine, Far: true, Plans: true},
			{Call: "ports.https", On: extension.OnMachine, Far: true, Plans: true},
		},
		Outline: &extension.Outline{
			Calls:  []string{"ports.list", "ports.share", "ports.unshare", "ports.declare", "ports.undeclare", "ports.https"},
			Tabs:   []string{"ports"},
			Awaits: []string{"a way to reach a port from outside the machine, given by a technology: the local network, a private network, a tunnel"},
		},
	}
}
