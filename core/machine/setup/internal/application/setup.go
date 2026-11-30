package application

import (
	"context"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/machine/setup/contract"
	"spwn.sh/core/machine/setup/internal/application/gateway"
	"spwn.sh/core/machine/setup/internal/domain"
)

// value: the preference that holds the name of this Mac, and the place its value came from when a Machinefile gave it.
const (
	name        = "name"
	machinefile = "machinefile"
	memory      = "memory"
)

type Setup struct {
	Preferences gateway.Preferences
	Folders     gateway.Folders
}

// invariant: the name is judged before anything is written; a Mac whose Machinefile gives its name keeps that one,
// and a name given beside it is refused with nothing written. The name is kept in the memory, then the folders of the
// program's data are made: a second run with the same name changes nothing, and one with another name renames.
func (s Setup) Init(ctx context.Context, in contract.Init) (contract.Setup, error) {
	named, from, err := s.named(ctx, in)
	if err != nil {
		return contract.Setup{}, err
	}
	if from != machinefile {
		if err := s.Preferences.Keep(ctx, name, named); err != nil {
			return contract.Setup{}, err
		}
	}
	folders, err := s.Folders.Make(ctx)
	if err != nil {
		return contract.Setup{}, err
	}
	return contract.Setup{Name: named, From: from, Folders: folders}, nil
}

// invariant: the plan of a first run is the run said in its order, judged as the run judges it, with the folders it
// would make; nothing is kept or made to say it.
func (s Setup) Plan(ctx context.Context, in contract.Init) (call.Plan, error) {
	named, from, err := s.named(ctx, in)
	if err != nil {
		return call.Plan{}, err
	}
	keep := "keep the name " + named + " in the memory of the engine"
	if from == machinefile {
		keep = "keep the name " + named + " the Machinefile gives, and write nothing for it"
	}
	folders, err := s.Folders.Planned()
	if err != nil {
		return call.Plan{}, err
	}
	return call.Plan{Steps: []string{keep, "make each folder of the program's data that is not there, and keep the ones that are"}, Writes: folders}, nil
}

func (s Setup) named(ctx context.Context, in contract.Init) (string, string, error) {
	if in.Name != "" && !domain.Sound(in.Name) {
		return "", "", contract.BadName.Of(in.Name)
	}
	value, from, err := s.Preferences.Get(ctx, name)
	if err != nil {
		return "", "", err
	}
	switch {
	case from == machinefile && in.Name != "" && in.Name != value:
		return "", "", contract.Declared.Of(value)
	case from == machinefile:
		return value, machinefile, nil
	case in.Name != "":
		return in.Name, memory, nil
	case value == "":
		return "", "", contract.Unnamed.Of("")
	}
	return value, memory, nil
}
