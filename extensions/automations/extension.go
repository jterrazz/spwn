package automations

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "automations",
		Summary: "See what a machine runs with no window, and remove what should not.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Outline: &extension.Outline{
			Calls:   []string{"automations.list", "automations.remove"},
			Tabs:    []string{"automations"},
			Glances: []string{"jobs"},
		},
	}
}
