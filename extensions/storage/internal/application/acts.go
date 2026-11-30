package application

import (
	"context"
	"fmt"
	"path"
	"slices"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/extensions/storage/internal/domain"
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

// invariant: a move takes the folder a plugin left to where its tool's settings say it keeps it now, read below the
// home, through the home of the door alone, with no program run: one that is not there, settings that name no place,
// or the place the tool still keeps it, or one inside the other, is nothing to move; a link at either place or on their way refuses it, and so does anything already at the place,
// which a move never replaces. Every refusal comes before the first file is copied, and the door keeps the source
// whole until every file landed with its bytes.
func (d Disk) Move(ctx context.Context, machine extension.Machine, in contract.LeftInput) (contract.Moved, error) {
	i := slices.IndexFunc(contract.Leaves, func(l contract.Left) bool { return l.Plugin == in.Plugin })
	if i < 0 {
		return contract.Moved{}, contract.NotLeft.Of(in.Plugin)
	}
	left := contract.Leaves[i]
	home, err := machine.Home(ctx)
	if err != nil {
		return contract.Moved{}, contract.Homeless.Because(machine.Name(), err)
	}
	holds, err := home.Holds(ctx, left.Folder)
	switch {
	case err != nil:
		return contract.Moved{}, contract.Linked.Because(left.Folder, err)
	case !holds:
		return contract.Moved{}, contract.NotLeft.Of(left.Folder)
	}
	settings, _, err := home.Read(ctx, left.Settings)
	if err != nil {
		return contract.Moved{}, contract.Unsaid.Because(in.Plugin+": "+left.Settings, err)
	}
	place := domain.Placed(settings, left.Key)
	if !place.Set {
		return contract.Moved{}, contract.NotLeft.Of(left.Folder + ": " + in.Plugin + " keeps it there")
	}
	to, below := place.Below, place.Below != ""
	if place.Whole != "" {
		to, below, err = home.Within(ctx, place.Whole)
		if err != nil {
			return contract.Moved{}, contract.Unsaid.Because(fmt.Sprintf("%s: %s sets %s", in.Plugin, left.Settings, left.Key), err)
		}
	}
	switch {
	case !below:
		return contract.Moved{}, contract.Unsaid.Of(fmt.Sprintf("%s: %s sets %s to no path below the home", in.Plugin, left.Settings, left.Key))
	case to == left.Folder || strings.HasPrefix(to, left.Folder+"/") || strings.HasPrefix(left.Folder, to+"/"):
		return contract.Moved{}, contract.NotLeft.Of(left.Folder + ": " + in.Plugin + " keeps it there")
	}
	there, err := home.Holds(ctx, to)
	switch {
	case err != nil:
		return contract.Moved{}, contract.Linked.Because(to, err)
	case there:
		return contract.Moved{}, contract.Held.Of(to)
	}
	if parent := path.Dir(to); parent != "." {
		if err := home.Make(ctx, parent); err != nil {
			return contract.Moved{}, contract.NotMoved.Because(left.Folder, err)
		}
	}
	if err := home.Move(ctx, left.Folder, to); err != nil {
		return contract.Moved{}, contract.NotMoved.Because(left.Folder, err)
	}
	return contract.Moved{Machine: machine.Name(), Plugin: in.Plugin, From: left.Folder, To: to}, nil
}
