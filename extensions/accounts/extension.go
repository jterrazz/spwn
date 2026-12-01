package accounts

import (
	"embed"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts/contract"
	"spwn.sh/extensions/accounts/internal/application"
	"spwn.sh/extensions/accounts/page"
)

//go:embed store
var shipped embed.FS

func Extension() extension.Extension {
	signins := application.SignIns{}
	return extension.Extension{
		Name:    "accounts",
		Summary: "Sign a machine in to the services its tools need.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Kinds:   []extension.Kind{extension.KindOf[contract.Provider](contract.Kind, shipped)},
		Calls: []extension.Call{
			extension.Bind(contract.List, signins.List),
			extension.Bind(contract.SignIn, signins.SignIn),
			extension.Bind(contract.SignOut, signins.SignOut),
		},
		Commands: []extension.Command{
			{Call: contract.List.Name, On: extension.OnMachine, Bare: true, Far: true, Refuses: []string{"accounts.machine-failed"}},
			{Call: contract.SignIn.Name, On: extension.OnMachine, Plans: true, Terminal: true, Refuses: []string{"accounts.no-provider", "accounts.already-signed-in", "accounts.machine-failed"}, Inputs: []extension.Input{
				{Name: "service", As: extension.AsArgument, Takes: extension.TakesText, Grammar: extension.NameGrammar, Required: true},
			}},
			{Call: contract.SignOut.Name, On: extension.OnMachine, Plans: true, Confirms: true, Refuses: []string{"accounts.no-provider", "accounts.not-signed-in", "accounts.machine-failed"},
				Question: extension.Question{Title: "Sign out of this service?", Detail: "The machine is signed out of the service, by the sign-out the service gives.", Loses: "The sign-in on the machine, until it is signed in again."}, Inputs: []extension.Input{
					{Name: "service", As: extension.AsArgument, Takes: extension.TakesText, Grammar: extension.NameGrammar, Required: true},
				}},
		},
		Keys:   []extension.Key{extension.KeyOf("signins", signins.Plan)},
		Pages:  []extension.Page{{ID: "sign-ins", Title: "Sign-ins", Icon: extension.KeyIcon, Order: 4, Pattern: extension.Listing, Answers: contract.List.Name, Acts: []string{contract.SignIn.Name, contract.SignOut.Name}, Blocks: page.SignIns}},
		Checks: []extension.Check{{Name: "expired", Read: signins.Expired}},
	}
}
