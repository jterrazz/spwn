package setting

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/setting/contract"
	"spwn.sh/core/machine/setting/internal/application"
	"spwn.sh/core/machine/setting/internal/application/gateway"
	"spwn.sh/core/machine/setting/internal/infrastructure/files"
	"spwn.sh/core/plugin"
)

// invariant: the brick gives its calls through the same API an extension does, and is handed the effect of every
// plugin of the store that has one; it reaches for neither, and names none. The files of the project are read and
// written through the door it is handed, below the project's folder alone. No door reaches the home of a machine of
// the fleet yet, so a setting that keeps blocks is refused there, having written nothing.
func Compose(project system.Files, given []plugin.Effect) extension.Extension {
	store := files.Store{Files: project}
	return Over(store, store, nil, given)
}

// value: the brick over the gateways it is handed: the door of each machine's home is asked of homes, and a nil homes
// is a fleet whose homes have none.
func Over(shelf gateway.Shelf, values gateway.Values, homes func(ctx context.Context, machine extension.Machine) (system.Files, error), given []plugin.Effect) extension.Extension {
	settings := application.Settings{Shelf: shelf, Values: values, Given: given, Homes: homes}
	return extension.Extension{
		Name:    "settings",
		Summary: "The settings of a machine, each one a named value that is set, read and taken back.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls: []extension.Call{
			extension.Bind(contract.Set, settings.Set),
			extension.Bind(contract.Get, settings.Get),
			extension.Bind(contract.Unset, settings.Unset),
		},
		Keys: []extension.Key{extension.PreparedOf("settings", application.Named, settings.Prepare)},
	}
}
