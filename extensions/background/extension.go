package background

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "background",
		Summary: "See what a machine runs with no window, and remove what should not.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Outline: &extension.Outline{
			Calls: []string{"background.list", "background.remove"},
			Tabs:  []string{"background"},
		},
	}
}
