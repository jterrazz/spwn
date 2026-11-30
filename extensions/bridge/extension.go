package bridge

import "spwn.sh/core/extension"

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "bridge",
		Summary: "Show a service of the host inside the closed place an agent works in, as an ordinary command.",
		Space:   extension.AgentSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Commands: []extension.Command{
			{Call: "bridge.list", On: extension.OnAgent, Refuses: []string{}, Bare: true},
			{Call: "bridge.start", On: extension.OnAgent, Refuses: []string{}, Plans: true, Inputs: []extension.Input{
				{Name: "service", As: extension.AsArgument, Takes: extension.TakesText, Grammar: extension.NameGrammar},
			}},
			{Call: "bridge.stop", On: extension.OnAgent, Refuses: []string{}, Plans: true, Inputs: []extension.Input{
				{Name: "service", As: extension.AsArgument, Takes: extension.TakesText, Grammar: extension.NameGrammar},
			}},
		},
		Outline: &extension.Outline{
			Calls: []string{"bridge.list", "bridge.start", "bridge.stop"},
			Pages: []extension.Outlined{{ID: "bridge", Title: "Bridge", Icon: extension.LinkIcon, Order: 1}},
			Awaits: []string{
				"the sign-ins `accounts` knows and the cookies the vault of the core keeps, reached through a concept of the core, since an extension never imports another",
				"a service started on the host, watched and started again, which no grant opens to an extension",
				"the services a plugin of the store declares, read from its manifest",
			},
		},
	}
}
