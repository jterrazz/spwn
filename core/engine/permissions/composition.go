package permissions

import (
	"spwn.sh/core/engine/permissions/contract"
	"spwn.sh/core/engine/permissions/internal/application"
	"spwn.sh/core/extension"
)

// invariant: the brick gives through the API, like every part of the program: two calls, and one check, which is how
// a permission that is missing reaches what a machine needs from its owner. It reaches a machine by the handle
// alone, so it declares the grant.
func Compose() extension.Extension {
	permissions := application.Permissions{}
	return extension.Extension{
		Name:    "permissions",
		Summary: "The consents the system of a machine gives Spwn, each one checked and asked for.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls: []extension.Call{
			extension.Bind(contract.List, permissions.List),
			extension.Bind(contract.Ask, permissions.Ask),
		},
		Checks: []extension.Check{{Name: "permissions", Read: permissions.Check}},
	}
}
