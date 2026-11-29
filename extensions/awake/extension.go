package awake

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "awake",
		Summary: "Keep a machine from sleeping while work runs on it, and say when it is kept.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Outline: &extension.Outline{
			Calls:   []string{"awake.read", "awake.keep", "awake.off"},
			Tabs:    []string{"awake"},
			Glances: []string{"sleep"},
		},
	}
}
