package setting

import (
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/setting/contract"
	"spwn.sh/core/machine/setting/internal/application"
	"spwn.sh/core/machine/setting/internal/application/ports"
	"spwn.sh/core/machine/setting/internal/infrastructure/files"
)

// invariant: the brick gives its calls through the same API an extension does, and is handed every setting the
// program was given by code; it reaches for neither.
func Compose(project string, given []extension.Setting) extension.Extension {
	store := files.Store{Root: project}
	return Over(store, store, given)
}

func Over(shelf ports.Shelf, values ports.Values, given []extension.Setting) extension.Extension {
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
