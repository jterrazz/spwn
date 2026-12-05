package activity

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "activity",
		Summary: "See how hard a machine works, now and over the last hours.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Outline: &extension.Outline{
			Calls: []string{"activity.read", "activity.sample"},
			Tabs:  []string{"activity"},
		},
	}
}
