package setup

import (
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/machine/setup/contract"
	"spwn.sh/core/machine/setup/internal/application"
	"spwn.sh/core/machine/setup/internal/application/gateway"
	"spwn.sh/core/machine/setup/internal/infrastructure/folders"
)

// value: what the first run is handed: the preferences of this Mac as the engine keeps them, the home of the owner
// and the folder of the program's data below it, and the one door a folder is opened through.
type Given struct {
	Preferences gateway.Preferences
	Home, Data  string
	Open        func(root string) (system.Files, error)
}

// invariant: the first run writes one row of the memory and the folders of the program's data, and nothing else:
// no file of the released program, no file of the owner.
func Compose(given Given) []call.Handler {
	setup := application.Setup{Preferences: given.Preferences, Folders: folders.Data{Home: given.Home, Data: given.Data, Open: given.Open}}
	return []call.Handler{call.BindPlan(contract.InitOf, setup.Init, setup.Plan)}
}
