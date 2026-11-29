package git

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/git/internal/domain"
)

func Extension() extension.Extension {
	return extension.Extension{
		Name:    "git",
		Summary: "Set how a machine signs what it commits.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Settings: []extension.Setting{{
			Name:    "git-signing",
			Summary: "Whether the machine signs its commits, with its own key.",
			Set:     domain.Signing,
			Undo:    domain.Unsigned(),
		}},
	}
}
