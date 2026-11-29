package application

import (
	"context"
	"slices"

	"spwn.sh/core/call"
	machines "spwn.sh/spaces/machine/machines/contract"
	"spwn.sh/spaces/machine/settings/contract"
	"spwn.sh/spaces/machine/settings/internal/application/ports"
	"spwn.sh/spaces/machine/settings/internal/domain"
)

type Settings struct {
	// value: the calls of the bricks this one needs; it asks `machines.list` and nothing else.
	Peers  *call.Router
	Shelf  ports.Shelf
	Values ports.Values
	// invariant: the fillers of the slot are dispatched by their key, and no key is written in this brick.
	Fillers []contract.Filler
}

func (s Settings) Set(ctx context.Context, in contract.SetInput) (contract.Applied, error) {
	effect, err := s.setting(ctx, in.Machine, in.Name)
	if err != nil {
		return contract.Applied{}, err
	}
	done, err := effect(in.Machine, in.Value)
	if err != nil {
		return contract.Applied{}, err
	}
	if err := s.Values.Set(in.Machine, in.Name, in.Value); err != nil {
		return contract.Applied{}, contract.StoreFailed.Because(in.Name, err)
	}
	return contract.Applied{Machine: in.Machine, Name: in.Name, Value: in.Value, Effect: done}, nil
}

func (s Settings) Get(ctx context.Context, in contract.GetInput) (contract.Setting, error) {
	if _, err := s.setting(ctx, in.Machine, in.Name); err != nil {
		return contract.Setting{}, err
	}
	value, set, err := s.Values.Get(in.Machine, in.Name)
	switch {
	case err != nil:
		return contract.Setting{}, contract.StoreFailed.Because(in.Name, err)
	case !set:
		return contract.Setting{}, contract.NotSet.Of(in.Name)
	}
	return contract.Setting{Machine: in.Machine, Name: in.Name, Value: value}, nil
}

// value: what setting a value of this name does on this machine: the effect of the filler listed under the name,
// or, for a setting the store declares, keeping the value once it is one the entry takes.
func (s Settings) setting(ctx context.Context, machine, raw string) (contract.Effect, error) {
	fleet, err := call.Ask(ctx, s.Peers, machines.List, machines.FleetInput{})
	if err != nil {
		return nil, contract.FleetFailed.Because(machine, err)
	}
	if !slices.ContainsFunc(fleet.Machines, func(m machines.Machine) bool { return m.Name == machine }) {
		return nil, contract.NoMachine.Of(machine)
	}
	name, err := domain.Named(raw)
	if err != nil {
		return nil, err
	}
	for _, filler := range s.Fillers {
		if filler.Key == name {
			return func(machine, value string) (string, error) {
				done, err := filler.Effect(machine, value)
				if err != nil {
					return "", contract.BadValue.Because(name+"="+value, err)
				}
				return done, nil
			}, nil
		}
	}
	declared, found, err := s.Shelf.Setting(name)
	switch {
	case err != nil:
		return nil, contract.StoreFailed.Because(name, err)
	case !found:
		return nil, contract.UnknownSetting.Of(name)
	}
	return func(_, value string) (string, error) { return "kept", domain.Accept(declared, value) }, nil
}
