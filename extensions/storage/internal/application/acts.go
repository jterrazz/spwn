package application

import (
	"context"
	"slices"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage/contract"
)

// invariant: an erase takes a plugin's folders of the table through the home of the door alone. Every folder is
// judged before any goes: one that is a link, or behind one, refuses the whole erase, and a folder not there is no
// folder to erase.
func (d Disk) Erase(ctx context.Context, machine extension.Machine, in contract.PluginInput) (contract.Erased, error) {
	i := slices.IndexFunc(contract.Keeps, func(k contract.Kept) bool { return k.Plugin == in.Plugin })
	if i < 0 {
		return contract.Erased{}, contract.NoData.Of(in.Plugin)
	}
	home, err := machine.Home(ctx)
	if err != nil {
		return contract.Erased{}, contract.Homeless.Because(machine.Name(), err)
	}
	var there []string
	for _, folder := range contract.Keeps[i].Folders {
		holds, err := home.Holds(ctx, folder)
		switch {
		case err != nil:
			return contract.Erased{}, contract.Linked.Because(folder, err)
		case holds:
			there = append(there, folder)
		}
	}
	erased := contract.Erased{Machine: machine.Name(), Plugin: in.Plugin, Erased: []string{}}
	for _, folder := range there {
		if err := home.Erase(ctx, folder); err != nil {
			return contract.Erased{}, contract.NotErased.Because(folder, err)
		}
		erased.Erased = append(erased.Erased, folder)
	}
	return erased, nil
}
