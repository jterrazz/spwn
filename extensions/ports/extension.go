package ports

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "ports",
		Summary: "See what listens on a machine, and share a port beyond it.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Outline: &extension.Outline{
			Calls:   []string{"ports.list", "ports.declare", "ports.undeclare", "ports.share", "ports.stop-sharing", "ports.set-https"},
			Tabs:    []string{"ports"},
			Glances: []string{"listening"},
			Awaits:  []string{"a way to reach a port from outside the machine, given by a technology: the local network, a private network, a tunnel"},
		},
	}
}
