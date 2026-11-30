package servers

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/servers/contract"
	"spwn.sh/extensions/servers/internal/application"
)

func Extension() extension.Extension {
	servers := application.New()
	return extension.Extension{
		Name:    "servers",
		Summary: "Make a machine a server: one that is kept, reached from outside and brought back when it stops.",
		Space:   extension.MachineSpace,
		Opt:     true,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls: []extension.Call{
			extension.Bind(contract.List, servers.List),
			extension.Bind(contract.Enable, servers.Enable),
			extension.Bind(contract.Disable, servers.Disable),
		},
		Commands: []extension.Command{
			{Call: contract.List.Name, On: extension.OnMachine, Bare: true, Far: true, Refuses: []string{}},
			{Call: contract.Enable.Name, On: extension.OnMachine, Far: true, Plans: true, Names: true, Refuses: []string{"servers.bad-check", "servers.declared"}, Question: extension.Question{Title: "Make this machine a server?", Detail: "Spwn starts it with its Mac, watches its health, and asks before anything stops it.", Loses: "Nothing: what the machine exposes widens, and `servers disable` takes it back."}, Inputs: []extension.Input{
				{Name: "check", As: extension.AsOption, Takes: extension.TakesText, Grammar: extension.FreeGrammar},
			}},
			{Call: contract.Disable.Name, On: extension.OnMachine, Far: true, Plans: true, Confirms: true, Refuses: []string{"servers.not-a-server", "servers.declared"}, Question: extension.Question{Title: "Disable this server?", Detail: "The machine keeps running and nothing is deleted; Spwn no longer starts it with its Mac nor watches its health.", Loses: "Being started again and watched; its check is kept for the next enable."}},
		},
		Histories: []extension.History{{Name: application.Checks, Description: "The check Spwn asks of the server, its last word alone.", Keeps: 1}},
	}
}
