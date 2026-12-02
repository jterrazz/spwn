package ports

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/ports/contract"
	"spwn.sh/extensions/ports/internal/application"
	"spwn.sh/extensions/ports/page"
)

func Extension() extension.Extension {
	ports := application.New()
	port := extension.Input{Name: "port", As: extension.AsArgument, Takes: extension.TakesNumber, Required: true}
	return extension.Extension{
		Name:    "ports",
		Summary: "See what listens on a machine, and share a port beyond it.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls: []extension.Call{
			extension.Bind(contract.List, ports.List),
			extension.Bind(contract.Share, ports.Share),
			extension.Bind(contract.Unshare, ports.Unshare),
			extension.Bind(contract.Declare, ports.Declare),
			extension.Bind(contract.Undeclare, ports.Undeclare),
			extension.Bind(contract.HTTPS, ports.HTTPS),
		},
		Commands: []extension.Command{
			{Call: contract.List.Name, On: extension.OnMachine, Bare: true, Far: true, Refuses: []string{"ports.unreadable"}, Inputs: []extension.Input{
				{Name: "all", As: extension.AsSwitch},
			}},
			{Call: contract.Share.Name, On: extension.OnMachine, Far: true, Plans: true, Names: true,
				Question: extension.Question{Title: "Share this port with the internet?", Detail: "Anyone on the internet reaches the port once it is shared; a private share asks nothing.", Loses: "Who could not reach the port, anyone on the internet, can reach it once shared."},
				Refuses:  []string{"ports.not-a-port", "ports.reserved", "ports.unknown-audience", "ports.no-tailscale", "ports.signed-out", "ports.taken", "ports.no-funnel-port", "ports.still-shared", "ports.refused", "ports.unreadable", "ports.released"},
				Inputs: []extension.Input{
					port,
					{Name: "to", As: extension.AsOption, Among: contract.Audiences, Default: contract.Unnamed},
				}},
			{Call: contract.Unshare.Name, On: extension.OnMachine, Far: true, Plans: true, Refuses: []string{"ports.not-a-port", "ports.not-shared", "ports.still-shared", "ports.unreadable", "ports.released"}, Inputs: []extension.Input{port}},
			{Call: contract.Declare.Name, On: extension.OnMachine, Far: true, Plans: true, Refuses: []string{"ports.not-a-port", "ports.unknown-route", "ports.unreadable"}, Inputs: []extension.Input{
				port,
				{Name: "via", As: extension.AsOption, Among: contract.Routes, Required: true},
				{Name: "url", As: extension.AsOption, Takes: extension.TakesURL},
			}},
			{Call: contract.Undeclare.Name, On: extension.OnMachine, Far: true, Plans: true, Refuses: []string{"ports.not-a-port", "ports.not-declared", "ports.unreadable"}, Inputs: []extension.Input{port}},
			{Call: contract.HTTPS.Name, On: extension.OnMachine, Far: true, Plans: true, Refuses: []string{"ports.unknown-scheme", "ports.no-tailscale", "ports.still-shared", "ports.refused", "ports.unreadable", "ports.released"}, Inputs: []extension.Input{
				{Name: "state", As: extension.AsArgument, Among: contract.Schemes, Required: true},
			}},
		},
		Pages:     []extension.Page{{ID: "ports", Title: "Ports", Icon: extension.ArrowsIcon, Order: 3, Pattern: extension.Listing, Answers: contract.List.Name, Acts: []string{contract.Share.Name}, Blocks: page.Ports, Brief: ports.Brief}},
		Jobs:      []extension.Job{{Name: "tailnet", Run: ports.Tick}},
		Histories: []extension.History{{Name: application.Kept, Description: "The ports of the machine Spwn shares and was told of, and the entries of the private network it owes a removal, its last word alone.", Keeps: 1}},
	}
}
