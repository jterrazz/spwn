package setting

import (
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/effect"
	"spwn.sh/core/machine/setting/contract"
	"spwn.sh/core/machine/setting/internal/application"
	"spwn.sh/core/machine/setting/internal/application/gateway"
	"spwn.sh/core/machine/setting/internal/infrastructure/files"
)

// invariant: the brick gives its calls through the same API an extension does, and is handed the effect of every
// plugin of the store that has one; it reaches for neither, and names none. The files of the project are read and
// written through the door it is handed, below the project's folder alone.
func Compose(project system.Files, given []effect.Effect) extension.Extension {
	store := files.Store{Files: project}
	return Over(store, store, given)
}

func Over(shelf gateway.Shelf, values gateway.Values, given []effect.Effect) extension.Extension {
	settings := application.Settings{Shelf: shelf, Values: values, Given: given}
	return extension.Extension{
		Name:    "settings",
		Summary: "The settings of a machine, each one a named value that is set, read and taken back.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls: []extension.Call{
			extension.Bind(contract.Set, settings.Set),
			extension.Bind(contract.Get, settings.Get),
			extension.Bind(contract.Unset, settings.Unset),
		},
	}
}
