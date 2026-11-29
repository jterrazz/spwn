package settings

import (
	"spwn.sh/core/call"
	"spwn.sh/spaces/machine/settings/contract"
	"spwn.sh/spaces/machine/settings/internal/application"
	"spwn.sh/spaces/machine/settings/internal/application/ports"
	"spwn.sh/spaces/machine/settings/internal/infrastructure/files"
)

// invariant: the program hands the brick the calls it may ask and what fills its slot by code; the brick never
// reaches for either.
func Compose(peers *call.Router, fillers ...contract.Filler) []call.Handler {
	store := files.Store{}
	return Over(peers, store, store, fillers...)
}

func Over(peers *call.Router, shelf ports.Shelf, values ports.Values, fillers ...contract.Filler) []call.Handler {
	settings := application.Settings{Peers: peers, Shelf: shelf, Values: values, Fillers: fillers}
	return []call.Handler{
		call.Bind(contract.Set, settings.Set),
		call.Bind(contract.Get, settings.Get),
	}
}
