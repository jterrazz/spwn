package setting

import (
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/effect"
	"spwn.sh/core/machine/setting/contract"
	"spwn.sh/core/machine/setting/internal/application"
	needs "spwn.sh/core/machine/setting/internal/application/contract"
	"spwn.sh/core/machine/setting/internal/infrastructure/files"
)

// invariant: the brick gives its calls through the same API an extension does, and is handed the effect of every
// plugin of the store that has one; it reaches for neither, and names none.
func Compose(project string, given []effect.Effect) extension.Extension {
	store := files.Store{Root: project}
	return Over(store, store, given)
}

func Over(shelf needs.Shelf, values needs.Values, given []effect.Effect) extension.Extension {
	settings := application.Settings{Shelf: shelf, Values: values, Given: given}
	return extension.Extension{
		Name:    "setting",
		Summary: "The settings of a machine, each one a named value that is set, read and taken back.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls: []extension.Call{
			extension.Bind(contract.Set, settings.Set),
			extension.Bind(contract.Get, settings.Get),
			extension.Bind(contract.Unset, settings.Unset),
		},
	}
}
