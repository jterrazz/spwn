package setup

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/machine/setup/contract"
	"spwn.sh/core/machine/setup/internal/application"
	"spwn.sh/core/machine/setup/internal/infrastructure/folders"
	"spwn.sh/core/machine/setup/internal/infrastructure/named"
)

// value: what the first run is handed: the shelf of the memory, the home of the owner and the folder of the
// program's data below it, and the one door a folder is opened through.
type Given struct {
	Shelf      record.Shelf
	Home, Data string
	Open       func(root string) (system.Files, error)
}

// value: the store the first run keeps the name of this Mac in, which the engine declares to the memory.
var Store = named.Store

// value: the name of this Mac the first run kept, read from the shelf of the memory; found false before it ran.
func Here(shelf record.Shelf) func(ctx context.Context) (string, bool, error) {
	return named.Open(shelf).Get
}

// invariant: the first run writes one record of the memory and the folders of the program's data, and nothing else:
// no file of the released program, no file of the owner.
func Compose(given Given) []call.Handler {
	setup := application.Setup{Name: named.Open(given.Shelf), Folders: folders.Data{Home: given.Home, Data: given.Data, Open: given.Open}}
	return []call.Handler{call.BindPlan(contract.InitOf, setup.Init, setup.Plan)}
}
