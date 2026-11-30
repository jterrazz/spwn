package application

import (
	"context"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/machine/setup/contract"
	"spwn.sh/core/machine/setup/internal/application/gateway"
	"spwn.sh/core/machine/setup/internal/domain"
)

type Setup struct {
	Name    gateway.Name
	Folders gateway.Folders
}

// invariant: the name is judged before anything is written. It is kept in the memory of the engine, then the folders
// of the program's data are made: a second run with the same name changes nothing, one with another name renames,
// and one with no name keeps the name kept.
func (s Setup) Init(ctx context.Context, in contract.Init) (contract.Setup, error) {
	named, err := s.named(ctx, in)
	if err != nil {
		return contract.Setup{}, err
	}
	if err := s.Name.Keep(ctx, named); err != nil {
		return contract.Setup{}, err
	}
	folders, err := s.Folders.Make(ctx)
	if err != nil {
		return contract.Setup{}, err
	}
	return contract.Setup{Name: named, Folders: folders}, nil
}

// invariant: the plan of a first run is the run said in its order, judged as the run judges it, with the folders it
// would make; nothing is kept or made to say it.
func (s Setup) Plan(ctx context.Context, in contract.Init) (call.Plan, error) {
	named, err := s.named(ctx, in)
	if err != nil {
		return call.Plan{}, err
	}
	folders, err := s.Folders.Planned()
	if err != nil {
		return call.Plan{}, err
	}
	return call.Plan{Steps: []string{"keep the name " + named + " in the memory of the engine", "make each folder of the program's data that is not there, and keep the ones that are"}, Writes: folders}, nil
}

func (s Setup) named(ctx context.Context, in contract.Init) (string, error) {
	if in.Name != "" {
		if !domain.Sound(in.Name) {
			return "", contract.BadName.Of(in.Name)
		}
		return in.Name, nil
	}
	kept, found, err := s.Name.Get(ctx)
	switch {
	case err != nil:
		return "", err
	case !found:
		return "", contract.Unnamed.Of("")
	}
	return kept, nil
}
