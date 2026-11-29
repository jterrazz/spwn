package devices

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "devices",
		Summary: "Say which devices may reach a machine, and forget one.",
		Grants:  []extension.Grant{extension.RunOnMachine, extension.HostFiles},
		Outline: &extension.Outline{
			Calls:  []string{"devices.list", "devices.add", "devices.forget"},
			Awaits: []string{"a secret kept by the host, which it holds and never reads back in clear"},
		},
	}
}
