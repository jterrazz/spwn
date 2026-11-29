package accounts

import (
	"embed"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts/contract"
	"spwn.sh/extensions/accounts/internal/application"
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
				{Name: "provider", As: extension.AsArgument, Takes: extension.TakesText, Required: true},
			}},
			{Call: contract.SignOut.Name, On: extension.OnMachine, Plans: true, Refuses: []string{"accounts.no-provider", "accounts.not-signed-in", "accounts.machine-failed"}, Inputs: []extension.Input{
				{Name: "provider", As: extension.AsArgument, Takes: extension.TakesText, Required: true},
			}},
		},
		Keys:   []extension.Key{extension.KeyOf("signins", signins.Plan)},
		Tabs:   []extension.Tab{{ID: "sign-ins", Title: "Sign-ins", Answers: contract.List.Name, Display: "signins"}},
		Checks: []extension.Check{{Name: "expired", Read: signins.Expired}},
	}
}
