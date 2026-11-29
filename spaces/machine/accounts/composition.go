package accounts

import (
	"spwn.sh/spaces/machine/accounts/internal/domain"
	settings "spwn.sh/spaces/machine/settings/contract"
)

// value: what this brick fills of the slots of others, for the program to list: the setting `git-signing`.
func Fillers() []settings.Filler {
	return []settings.Filler{{Key: "git-signing", Effect: domain.Signing}}
}
